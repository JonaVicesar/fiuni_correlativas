import { useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBell, faCalendar, faEnvelope, faClock, faLayerGroup, faArrowRight, faMagnifyingGlass } from "@fortawesome/free-solid-svg-icons";
import { apiFetch, parseJwt } from "../api";

const FILTROS = [
  ["todas", "Todas"],
  ["cursando", "Cursando"],
  ["anterior", "Anteriores"],
];

// la api oficial usa codigos con ceros ("012") en algunos endpoints y sin ceros en
// otros, tembo
function normCodigo(codigo) {
  const texto = String(codigo ?? "").trim();
  return /^\d+$/.test(texto) ? String(Number(texto)) : texto;
}

export default function Notificaciones({session, onNavegar}){
  const [materias,setMaterias]=useState([]);
  const [seleccion,setSeleccion]=useState(new Set());
  const [habilitado,setHabilitado]=useState(false);
  const [diasAnticipacion,setDiasAnticipacion]=useState(3);
  const [horaNotificacion,setHoraNotificacion]=useState("13:30");
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [msg,setMsg]=useState("");
  const [tienePref,setTienePref]=useState(false);
  const [completas,setCompletas]=useState(true);
  const [filtro,setFiltro]=useState("todas");
  const [busqueda,setBusqueda]=useState("");

  const nombre = session.nombre || parseJwt(session.token)?.unique_name || "";
  const email = session.email || parseJwt(session.token)?.email || parseJwt(session.token)?.unique_name || "";

  useEffect(()=>{
    let cancel=false;
    async function load(){
      try{
        const estado=await apiFetch("/notificaciones/estado",{token:session.token});
        if(cancel) return;
        const disponibles = estado?.disponibles || [];
        const subs = estado?.suscripciones || [];
        const pref = estado?.preferencias || null;
        setMaterias(disponibles);
        setCompletas(estado?.disponibles_completas !== false);
        setSeleccion(new Set(subs.map(s=>normCodigo(s.materia_codigo))));
        if(pref){
          setTienePref(true);
          setHabilitado(pref.habilitado);
          setDiasAnticipacion(pref.dias_anticipacion ?? 3);
          setHoraNotificacion(pref.hora_notificacion ?? "13:30");
        } else {
          // si no hay preferencias en DB no esta suscripto
          setTienePref(false);
          setHabilitado(false);
        }
      }catch(e){ setMsg(e.message);} finally{ if(!cancel) setLoading(false); }
    }
    load(); return()=>{cancel=true;};
  },[session.token]);

  const visibles = materias.filter(m=>{
    if(filtro!=="todas" && m.origen!==filtro) return false;
    const q=busqueda.trim().toLowerCase();
    return !q || String(m.nombre||"").toLowerCase().includes(q);
  });
  const visiblesSeleccionadas = visibles.filter(m=>seleccion.has(normCodigo(m.codigo))).length;
  const todasVisibles = visibles.length>0 && visiblesSeleccionadas===visibles.length;
  const todas = materias.length>0 && materias.every(m=>seleccion.has(normCodigo(m.codigo)));

  const toggle=(codigo)=>{
    const clave=normCodigo(codigo);
    const n=new Set(seleccion);
    if(n.has(clave)) n.delete(clave); else n.add(clave);
    setSeleccion(n);
  };
  const toggleTodas=()=>{
    const n=new Set(seleccion);
    if(todasVisibles) visibles.forEach(m=>n.delete(normCodigo(m.codigo)));
    else visibles.forEach(m=>n.add(normCodigo(m.codigo)));
    setSeleccion(n);
  };

  const guardar=async()=>{
    setSaving(true); setMsg("");
    try{
      const payload = materias.filter(m=>seleccion.has(normCodigo(m.codigo)));
      await apiFetch("/notificaciones/suscripciones",{method:"POST", token:session.token, body:{materias: payload.map(m=>({codigo:m.codigo, nombre:m.nombre})), reemplazar: completas}});
      await apiFetch("/notificaciones/preferencias",{method:"PUT", token:session.token, body:{habilitado, diasAnticipacion, horaNotificacion}});
      setTienePref(true);
      setMsg("Guardado ✓");
    }catch(e){ setMsg(e.message); } finally{ setSaving(false); }
  };

  if(loading) return <div className="main"><div className="loading"><div className="spinner" /><span className="loading-text">Cargando notificaciones…</span></div></div>;
  return <div className="main" style={{maxWidth:720}}>
    <div className="notif-header">
      <h2 className="notif-titulo"><FontAwesomeIcon icon={faBell} style={{color:"var(--accent)", marginRight:8}}/>Notificaciones</h2>
      <p className="notif-sub">Elegí de qué materias querés recibir avisos, estés cursando o no.</p>
    </div>

    <div className="notif-banner">
      <div className="notif-banner-icon"><FontAwesomeIcon icon={faCalendar} /></div>
      <div className="notif-banner-text">
        <strong>Recordá</strong> que para recibir notificaciones deben estar en la agenda, podés agregar eventos y tus compañeros lo verán también.
        {onNavegar && <button className="notif-banner-link" onClick={()=>onNavegar("agenda")}>Ir a Agenda <FontAwesomeIcon icon={faArrowRight} style={{marginLeft:4,fontSize:".7rem"}}/></button>}
      </div>
    </div>

    <div className="notif-card">
      <div className="notif-card-head">
        <FontAwesomeIcon icon={faEnvelope} className="notif-card-icon" />
        <div>
          <div className="notif-card-label">Tu correo</div>
          <div className="notif-card-value">{email || "—"} <span className="notif-card-dim">· {nombre}</span></div>
          <div className="notif-card-hint">Autocompletado desde tu sesión.</div>
        </div>
      </div>
    </div>

    <div className="notif-card">
      <div className="notif-card-title"><FontAwesomeIcon icon={faClock} style={{marginRight:6}}/>Preferencias {!tienePref && seleccion.size===0 ? <span className="notif-badge" style={{background:"var(--text-dim)"}}>No suscripto</span> : habilitado ? <span className="notif-badge" style={{background:"var(--aprobada)"}}>Activo</span> : <span className="notif-badge" style={{background:"var(--bloqueada-t)"}}>Pausado</span>}</div>
      {!tienePref && seleccion.size===0 && <div className="notif-empty" style={{marginBottom:12, border:"1px dashed var(--border)", borderRadius:8}}>Aún no estás suscripto. Elegí materias y guardá para empezar a recibir correos.</div>}

      <label className="notif-switch">
        <input type="checkbox" checked={habilitado} onChange={e=>setHabilitado(e.target.checked)} />
        <span className="notif-switch-slider" />
        <span className="notif-switch-label">Notificaciones <b>{habilitado ? "habilitadas" : "pausadas"}</b></span>
      </label>
      {!habilitado && tienePref && <div className="notif-hint">No recibirás correos hasta volver a habilitarlas.</div>}
      {!habilitado && !tienePref && seleccion.size===0 && <div className="notif-hint">Guardá con notificaciones habilitadas para suscribirte.</div>}
      {habilitado && <div className="notif-hint">Con las notificaciones habilitadas, las materias nuevas del tablero se suscriben automáticamente.</div>}

      <div className="notif-grid">
        <label className="notif-field">
          <span className="notif-field-label">Avisarme con</span>
          <div className="notif-field-row">
            <input
              type="number"
              min={0}
              max={30}
              value={diasAnticipacion}
              onChange={e=>setDiasAnticipacion(Math.max(0, Math.min(30, Number(e.target.value))))}
              className="notif-input"
            />
            <span className="notif-field-suffix">día(s) de anticipación</span>
          </div>
        </label>
        <label className="notif-field">
          <span className="notif-field-label">A las</span>
          <select value={horaNotificacion} onChange={e=>setHoraNotificacion(e.target.value)} className="notif-select">
            {Array.from({length:96},(_,i)=>{
              const h=String(Math.floor(i/4)).padStart(2,"0");
              const m=String((i%4)*15).padStart(2,"0");
              const v=`${h}:${m}`;
              return <option key={v} value={v}>{v}</option>;
            })}
          </select>
        </label>
      </div>
    </div>

    <div className="notif-card">
      <div className="notif-card-title"><FontAwesomeIcon icon={faLayerGroup} style={{marginRight:6}}/>Materias disponibles <span className="notif-badge">{materias.length}</span></div>
      {!completas && <div className="notif-aviso">No pudimos leer tu libreta en este momento, así que solo mostramos las materias que cursás. Tus suscripciones anteriores no se modifican.</div>}
      {materias.length===0 ? (
        <div className="notif-empty">No hay materias para suscribir todavía.</div>
      ) : (
        <>
          <div className="notif-toolbar">
            <div className="notif-buscador">
              <FontAwesomeIcon icon={faMagnifyingGlass} />
              <input
                type="text"
                placeholder="Buscar materia…"
                value={busqueda}
                onChange={e=>setBusqueda(e.target.value)}
              />
            </div>
            <div className="notif-filtros">
              {FILTROS.map(([valor, label])=>(
                <button
                  key={valor}
                  type="button"
                  onClick={()=>setFiltro(valor)}
                  className={`notif-filtro ${filtro===valor ? "activo" : ""}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <label className="notif-chip notif-chip-todas">
            <input type="checkbox" checked={todasVisibles} onChange={toggleTodas} />
            <span>{todasVisibles ? "Quitar las visibles" : `Seleccionar las visibles (${visibles.length})`}</span>
          </label>

          {visibles.length===0 ? (
            <div className="notif-empty">Sin materias para este filtro.</div>
          ) : (
            <div className="notif-materias-grid">
              {visibles.map(m=>{
                const activo = seleccion.has(normCodigo(m.codigo));
                return (
                  <label key={`${m.origen}-${m.codigo}`} className={`notif-materia ${activo ? "activo" : ""}`}>
                    <input type="checkbox" checked={activo} onChange={()=>toggle(m.codigo)} />
                    <div className="notif-materia-info">
                      <span className="notif-materia-nombre">{m.nombre}</span>
                      <span className="notif-materia-codigo">
                        {m.codigo}
                        {m.origen==="cursando" ? " · Cursando" : ` · Anterior${m.pp ? ` · PP ${m.pp}%` : ""}${m.periodo ? ` · ${m.periodo}` : ""}`}
                      </span>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>

    <div className="notif-actions">
      <button onClick={guardar} disabled={saving} className="btn-primary notif-guardar">{saving?"Guardando…":"Guardar cambios"}</button>
      {msg && <span className={`notif-msg ${msg.includes("Guardado") ? "ok" : "err"}`}>{msg}</span>}
      {todas && <span className="notif-hint" style={{paddingLeft:0}}>Todas las materias seleccionadas.</span>}
    </div>
  </div>;
}
