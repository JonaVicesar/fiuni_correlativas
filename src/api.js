import { API } from "./constants";

//funcion para manejar el localStorage
export const storage = {
  get: (k) => {
    try {
      const raw = localStorage.getItem(k);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
  del: (k) => localStorage.removeItem(k),
};

//funcion para hacer fetch al backend
// opciones: { method, body, token, cache=true, cacheTtl, skipAuthRedirect }
export async function apiFetch(path, { method = "GET", body, token, cache = true, cacheTtl, skipAuthRedirect, ..._ignored } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`; //si hay token se agrega al header

  const ttl = cache === false ? 0 : (cacheTtl ?? ttlPara(path, method));

  if (ttl > 0) {
    const key = cacheKey(path, method, body, token);
    const cacheado = cacheGet(key);
    if (cacheado !== null) return clonar(cacheado);
    const enVuelo = inflight.get(key);
    if (enVuelo) return clonar(await enVuelo);
    const promesa = fetch(`${API}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    })
      .then((res) => manejarRespuesta(res, path, skipAuthRedirect))
      .then((data) => {
        cacheSet(key, data, ttl);
        return data;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, promesa);
    return clonar(await promesa);
  }

  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await manejarRespuesta(res, path, skipAuthRedirect);
  if (path.includes("/auth/login") && Array.isArray(data?.materias)) {
    // el login ya trajo las materias del backend usamos la cache con
    // la clave del token nuevo para que el dashboard no vuelva a pedirlas
    clearApiCache();
    cacheSet(cacheKey("/materias", "GET", undefined, data.token), data.materias, ttlPara("/materias", "GET"));
  }
  invalidarPorMutacion(method, path);
  return data;
}

async function manejarRespuesta(res, path, skipAuthRedirect = false) {
  const manejarError401 = !skipAuthRedirect && !path.includes("/login"); //manejamos el error 401 solo si no es una peticion al login

  if (res.status === 401 && manejarError401) {
    storage.del("session");
    clearApiCache();
    window.location.reload();
    throw new Error("Sesión expirada");
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    //obtenemos el mensaje y el status desde el backend
    const errorMessage = err.detail || err.message || `Error ${res.status}`;
    const error = new Error(errorMessage);
    error.status = res.status;
    throw error;
  }

  return res.json();
}
//capas de cache, memoria (Map, instantanea entre vista) y sessionStorage 
//no se cachean /auth ni posts
const PREFIJO_SS = "apicache:v1|";
const cache = new Map(); // key { expira, data }
const inflight = new Map();

// TTL por endpoint
function ttlPara(path, method) {
  if (path.includes("/auth")) return 0;
  if (method === "GET" || esPostCacheable(path)) {
    if (path.startsWith("/aulas/ocupadas")) return 2 * 60 * 1000;
    if (path.startsWith("/aulas")) return 30 * 60 * 1000;
    if (path.startsWith("/libreta")) return 10 * 60 * 1000;
    if (path.startsWith("/perfil/")) return 10 * 60 * 1000;
    if (path.startsWith("/materias") || path.startsWith("/mis-materias")) return 5 * 60 * 1000;
    if (path.startsWith("/tareas")) return 5 * 60 * 1000;
    if (path.startsWith("/asistencia/")) return 5 * 60 * 1000;
    if (path.includes("/classroom/tareas")) return 5 * 60 * 1000;
    if (path.startsWith("/mapa")) return 60 * 1000;
    if (path.startsWith("/examenes/derechos")) return 30 * 1000;
    if (path.startsWith("/exams") || path.startsWith("/examenes")) return 60 * 1000;
    if (path.startsWith("/notificaciones/estado")) return 60 * 1000;
    if (path.includes("/classroom/status")) return 30 * 1000;
    return 30000;
  }
  return 0;
}

// POSTs que son consultas (no mutan nada en el backend)
function esPostCacheable(path) {
  return (
    path.startsWith("/tareas") ||
    path.startsWith("/exams") ||
    path.startsWith("/examenes") ||
    path.startsWith("/asistencia/")
  );
}

function usuarioDe(token) {
  if (!token) return "anon";
  const p = parseJwt(token);
  return p?.sub || p?.unique_name || p?.email || hash(token);
}

function hash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function stableStringify(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "";
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(",")}]`;
  return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(v[k])}`).join(",")}}`;
}

function cacheKey(path, method, body, token) {
  const cuerpo = method === "GET" || !body ? "" : `|${hash(stableStringify(body))}`;
  return `${usuarioDe(token)}|${method}|${path}${cuerpo}`;
}

function ssGet(key) {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(PREFIJO_SS + key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function ssSet(key, entry) {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(PREFIJO_SS + key, JSON.stringify(entry));
  } catch {
  }
}

function cacheGet(key) {
  const entry = cache.get(key);
  if (entry) {
    if (Date.now() <= entry.expira) return entry.data;
    cache.delete(key);
  }
  const persistido = ssGet(key);
  if (persistido && Date.now() <= persistido.expira) {
    cache.set(key, persistido);
    return persistido.data;
  }
  return null;
}

function cacheSet(key, data, ttl) {
  const entry = { expira: Date.now() + ttl, data };
  cache.set(key, entry);
  ssSet(key, entry);
}

/** Lee la cache sincronicamente (para inicializar estados sin spinner) */
export function cachePeek(path, { method = "GET", body, token } = {}) {
  if (ttlPara(path, method) === 0) return null;
  const data = cacheGet(cacheKey(path, method, body, token));
  return data === null ? null : clonar(data);
}

/** borra de la cache todo lo que contenga `pattern` en la clave */
export function invalidarCache(pattern) {
  if (!pattern) return clearApiCache();
  for (const key of [...cache.keys()]) if (key.includes(pattern)) cache.delete(key);
  if (typeof sessionStorage !== "undefined") {
    try {
      for (const key of Object.keys(sessionStorage)) {
        if (key.startsWith(PREFIJO_SS) && key.includes(pattern)) sessionStorage.removeItem(key);
      }
    } catch {}
  }
}

export function clearApiCache() {
  cache.clear();
  inflight.clear();
  if (typeof sessionStorage !== "undefined") {
    try {
      for (const key of Object.keys(sessionStorage)) {
        if (key.startsWith(PREFIJO_SS)) sessionStorage.removeItem(key);
      }
    } catch {}
  }
}

// Mutaciones que invalidan lecturas relacionadas
const INVALIDACIONES = [
  [/^POST \/perfil\//, ["/perfil/"]],
  [/^POST \/inscripcion-examen$/, ["/examenes/derechos", "/exams", "/examenes"]],
  [/^(POST|PUT) \/notificaciones\//, ["/notificaciones/estado"]],
];
function invalidarPorMutacion(method, path) {
  if (method === "GET" || (method === "POST" && esPostCacheable(path))) return;
  for (const [re, patterns] of INVALIDACIONES) {
    if (re.test(`${method} ${path.split("?")[0]}`)) patterns.forEach(invalidarCache);
  }
  if (path.includes("/classroom/")) invalidarCache("/classroom/tareas");
}

function clonar(data) {
  return JSON.parse(JSON.stringify(data));
}

/**
 * Extrae el payload de un token JWT sin verificar la firma.
 * Esto permite obtener el nombre real del usuario desde el token,
 * que no puede ser manipulado desde localStorage sin romper la sesión.
 */
export function parseJwt(token) {
  try {
    const base64Url = token.split(".")[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join(""),
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}
