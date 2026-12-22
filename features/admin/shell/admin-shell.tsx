"use client"
import { WorkforceView, adminSections, workerSections } from "@/features/admin/laboral/view"
import { useLabor } from "@/features/admin/laboral/provider"
import { WorkforceSummary } from "@/features/admin/laboral/summary"
import type { PrivateEmployee } from "@/features/admin/personal/types"
import { signOut } from "@/app/login/actions"
import { AgendaView } from "@/features/admin/agenda/view"
import { ExpensesView } from "@/features/admin/gastos/view"
import { InvoiceEditor } from "@/features/admin/facturacion/invoice-editor"
import { CRMView } from "@/features/admin/crm/view"
import { InvoicesView } from "@/features/admin/facturacion/view"
import { DashboardView } from "@/features/admin/inicio/view"
import { JobsView } from "@/features/admin/obras/view"
import { QuoteDetail } from "@/features/admin/presupuestos/quote-detail"
import { QuotesView } from "@/features/admin/presupuestos/view"
import { AdminContext } from "@/features/admin/shared/state/admin-context"
import { dateES, modules, type Module } from "@/features/admin/shared/state/model"
import { useDemo } from "@/features/admin/shared/state/provider"
import { EditorDialog, type Editor } from "@/features/admin/shared/ui/editor-dialog"
import { Panel } from "@/features/admin/shared/ui/panel"
import { Printable, type PrintItem } from "@/features/admin/shared/ui/printable"
import { LoadingLogo, PrivateLoadingScreen } from "../shared/ui/loading-logo"
import { ASSET_PATH } from "@/lib/company/assets"
import {
  BriefcaseBusiness,
  CalendarDays,
  ChartNoAxesCombined,
  Clock3,
  FileCheck2,
  FileText,
  Files,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Users,
  Wallet,
  X,
} from "lucide-react"
import Link from "next/link"
import type { PrivateRole } from "@/lib/auth/session"
import { Fragment, useEffect, useState } from "react"

export const moduleSlugs = [
  "inicio",
  "crm",
  "presupuestos",
  "obras",
  "agenda",
  "personal",
  "nominas",
  "facturacion",
  "compras",
  "materiales",
  "documentacion",
  "informes",
  "ajustes",
]
const icons = [
  LayoutDashboard,
  Users,
  Files,
  BriefcaseBusiness,
  CalendarDays,
  Users,
  Wallet,
  FileCheck2,
  FileText,
  ShoppingBag,
  Package,
  ShieldCheck,
  ChartNoAxesCombined,
  Settings2,
]
const labels:Partial<Record<Module,string>>={"CRM y clientes":"Clientes","Facturación":"Facturas emitidas","Compras":"Gastos"}
const adminModules:Module[]=["Inicio","CRM y clientes","Presupuestos","Facturación","Compras","Agenda","Obras"]

const views: Partial<Record<Module, React.ComponentType>> = {
  Inicio: DashboardView,
  "CRM y clientes": CRMView,
  Presupuestos: QuotesView,
  Obras: JobsView,
  Agenda: AgendaView,
  Facturación: InvoicesView,
  Compras: ExpensesView,
}

export function AdminShell({ authorizedRole, displayName, employees, peopleLoadError, workerCreationConfigured }: { authorizedRole: PrivateRole; displayName: string; employees: PrivateEmployee[]; peopleLoadError: boolean; workerCreationConfigured: boolean }) {
  const demo = useDemo()
  const labor = useLabor()
  const isAdmin = authorizedRole === "Dirección"
  const available: Module[] = isAdmin ? [...adminModules, "Personal", "Ajustes"] : ["Inicio", "Obras", "Agenda", "Personal"]
  const [laborSection,setLaborSection] = useState(isAdmin?"Control de empleados":"Mi fichaje")
  const [employeesOpen,setEmployeesOpen] = useState(false)
  useEffect(()=>{setEmployeesOpen(sessionStorage.getItem("moya-employees-open")==="true");const section=new URLSearchParams(location.search).get("empleados");if(section&&(isAdmin?adminSections:[...workerSections,"Vacaciones y ausencias"]).includes(section)){setLaborSection(!isAdmin&&section==="Vacaciones y ausencias"?"Mis solicitudes":section);setEmployeesOpen(true)}},[isAdmin])
  const [module, setModule] = useState<Module>("Inicio")
  const [search, setSearch] = useState("")
  const [jobFilter, setJobFilter] = useState("")
  const [personFilter, setPersonFilter] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [quoteEditor,setQuoteEditor]=useState("")
  const [invoiceEditor, setInvoiceEditor] = useState<{ jobId?: string; invoiceId?: string;leadId?:string;quoteId?:string;kind?:"outgoing"|"incoming" } | null>(null)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [printItem, setPrintItem] = useState<PrintItem | null>(null)
  useEffect(() => {
    const syncLocation = () => {
      const params = new URLSearchParams(window.location.search)
      const index = moduleSlugs.indexOf(params.get("modulo") || "")
      setModule(index >= 0 ? modules[index] : "Inicio")
      setJobFilter(params.get("obra") || "")
      setStatusFilter(params.get("vista") || "")
      setSearch("")
      setPersonFilter("")
      const section = params.get("empleados")
      const sections = isAdmin ? adminSections : workerSections
      setLaborSection(section && sections.includes(section) ? section : isAdmin ? "Control de empleados" : "Mi fichaje")
    }
    syncLocation()
    window.addEventListener("popstate", syncLocation)
    return () => window.removeEventListener("popstate", syncLocation)
  }, [isAdmin])
  useEffect(() => {
    if (!available.includes(module)) setModule("Inicio")
  }, [isAdmin, module])
  useEffect(() => { if(demo.ready) void demo.ensureModule(module) }, [module,demo.ready,demo.ensureModule])
  if (!demo.ready)
    return <PrivateLoadingScreen />
  const role = authorizedRole
  const allowed = available
  const View = views[module] || DashboardView
  const nav = (target: Module, filter = "", jobId = "") => {
    if (!allowed.includes(target)) return
    setModule(target)
    if(target === "Personal") {
      setEmployeesOpen(true)
      setLaborSection(filter && (isAdmin ? adminSections : workerSections).includes(filter) ? filter : isAdmin ? "Control de empleados" : "Mi fichaje")
    }
    setSearch("")
    setStatusFilter(filter)
    setJobFilter(jobId)
    setPersonFilter("")
    setMobileOpen(false)
    const params = new URLSearchParams({ modulo: moduleSlugs[modules.indexOf(target)] })
    if (jobId) params.set("obra", jobId)
    if (filter) params.set(target === "Personal" ? "empleados" : "vista", filter)
    const next = `/admin?${params}`
    if (next !== location.pathname + location.search) window.history.pushState(null, "", next)
  }
  const laborNav = (section:string) => {
    nav("Personal",section);setEmployeesOpen(true)
    sessionStorage.setItem("moya-employees-open","true")
  }
  const employeeMenu = <div className="labor-nav-group"><button onClick={()=>{if(collapsed)setCollapsed(false);setEmployeesOpen(collapsed||!employeesOpen);sessionStorage.setItem("moya-employees-open",String(collapsed||!employeesOpen))}} aria-expanded={employeesOpen} aria-controls="employee-subnav" title="Empleados" className={module==="Personal"?"active":""}><Users size={18}/><span>Empleados</span><span aria-hidden="true">{employeesOpen?"⌃":"⌄"}</span>{labor.data?.requests.some(r=>["pending","review","documentation"].includes(r.status))&&<small>{labor.data.requests.filter(r=>["pending","review","documentation"].includes(r.status)).length}</small>}</button>{employeesOpen&&<div id="employee-subnav" className="labor-subnav">{adminSections.map(section=><button key={section} onClick={()=>laborNav(section)} aria-current={module==="Personal"&&laborSection===section?"page":undefined} className={module==="Personal"&&laborSection===section?"active":""} title={section}><span>{section}</span></button>)}</div>}</div>
  return (
    <AdminContext.Provider
      value={{
        state: demo.state,
        employees,
        role,
        search,
        jobFilter,
        personFilter,
        statusFilter,
        nav,
        openQuote:setQuoteEditor,
        openInvoice: (jobId, invoiceId, source) => { setQuoteEditor(""); setEditor(null); setInvoiceEditor({ jobId, invoiceId, ...source }) },
        edit: setEditor,
        print: setPrintItem,
        dispatch: demo.dispatch,
      }}
    >
      {quoteEditor&&demo.state.quotes.filter(q=>q.id===quoteEditor).map(q=><QuoteDetail key={`${q.id}-${JSON.stringify(q)}`} quote={q} resetSelection={()=>setQuoteEditor("")}/>)}
      {invoiceEditor && <InvoiceEditor {...invoiceEditor} close={() => setInvoiceEditor(null)} />}
      <main
        className={`moya-admin ${collapsed ? "sidebar-collapsed" : ""} ${mobileOpen ? "sidebar-open" : ""}`}
      >
        <div className="a-mobile-scrim" onClick={() => setMobileOpen(false)} />
        <aside className="a-sidebar">
          <Link href="/" className="a-brand">
            <img
              src={`${ASSET_PATH}/logo-projectes.png`}
              alt="Construccions Germans Moya"
            />
          </Link>
          <div className="a-sidebar-label">
            <span>ESPACIO DE GESTIÓN</span>
            <button
              onClick={() => setCollapsed(!collapsed)}
              aria-label={collapsed ? "Expandir menú" : "Plegar menú"}
            >
              <PanelLeftClose size={18} />
            </button>
            <button
              className="a-mobile-close"
              onClick={() => setMobileOpen(false)}
              aria-label="Cerrar menú"
            >
              <X size={18} />
            </button>
          </div>
          <nav aria-label="Módulos de administración">
            {(isAdmin ? adminModules : [...modules]).map((m) => {
              const i=modules.indexOf(m)
              const Icon = icons[i]
              return allowed.includes(m) ? (
                <Fragment key={m}>{isAdmin&&m === "Agenda"&&employeeMenu}
                <button
                  key={m}
                  className={module === m && (isAdmin || m !== "Personal" || laborSection === "Mi fichaje") ? "active" : ""}
                  onClick={() => nav(m)}
                  aria-current={module === m && (isAdmin || m !== "Personal" || laborSection === "Mi fichaje") ? "page" : undefined}
                  title={m}
                >
                  <Icon size={18} />
                  <span>{!isAdmin&&m==="Personal"?"Mi fichaje":labels[m]||m}</span>

                </button></Fragment>
              ) : null
            })}
          {!isAdmin&&workerSections.filter(s=>s!=="Mi fichaje").map(s=><button key={s} className={module==="Personal"&&laborSection===s?"active":""} aria-current={module==="Personal"&&laborSection===s?"page":undefined} onClick={()=>laborNav(s)}><CalendarDays size={18}/><span>{s}</span></button>)}
          </nav>
        </aside>
        <div className="a-main">
          <header className="a-topbar">
            <button
              className="a-menu-button"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menú de administración"
              aria-expanded={mobileOpen}
            >
              <Menu size={21} />
            </button>
            <div className="a-breadcrumb">
              Germans Moya <span>/</span> {module==="Personal"?laborSection:labels[module]||module}
            </div>
            <span className="a-demo-pill">Área privada</span>
            <div className="a-user">
              <span>
                {displayName.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase()}
              </span>
              <div>
                <strong>{role}</strong>
                <small>{displayName}</small>
              </div>
            </div>
            <button
              className="a-logout"
              onClick={() => {
                setEditor(null)
                setPrintItem(null)
                void signOut()
              }}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
            >
              <LogOut size={18} />
              <span>Cerrar sesión</span>
            </button>
          </header>
          <div className="a-page">
            <div className="a-page-heading">
              <div>
                <h1>
                  {module === "Inicio" ? "Tu espacio de gestión" : module==="Personal"?laborSection:labels[module]||module}
                </h1>
              </div>
              <span className="a-period">
                <CalendarDays size={16} />
                {dateES(new Date().toISOString())}

              </span>
            </div>
            {(demo.refreshing || demo.updatesAvailable) && <div className="a-action-row">
              {demo.refreshing ? <LoadingLogo label="Actualizando datos…" compact /> : <button className="a-button secondary" onClick={()=>void demo.refreshCRM().catch(()=>{})}>Cargar cambios de otra pestaña</button>}
            </div>}
            {module === "Obras" && (
              <div className="a-filters">
                <label>
                  Obra
                  <select
                    aria-label="Filtrar por obra"
                    value={jobFilter}
                    onChange={(e) => setJobFilter(e.target.value)}
                  >
                    <option value="">Todas las obras</option>
                    {demo.state.jobs.map((j) => (
                        <option key={j.id} value={j.id}>
                          {j.title}
                        </option>
                      ))}
                  </select>
                </label>
                  <label>
                    Estado / filtro
                    <input
                      aria-label="Filtrar por estado"
                      placeholder="Todos"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                    />
                  </label>
                {(jobFilter || statusFilter) && (
                  <button
                    className="a-link"
                    onClick={() => {
                      setSearch("")
                      setJobFilter("")
                      setStatusFilter("")
                      setPersonFilter("")
                    }}
                  >
                    Limpiar filtros ×
                  </button>
                )}
              </div>
            )}
            {allowed.includes(module) ? (
              module === "Personal" ? <WorkforceView section={laborSection} onSection={laborNav} employees={employees} configured={workerCreationConfigured} loadError={peopleLoadError}/> : module === "Ajustes" ? <Panel title="Acceso y permisos"><p>Tu perfil: {role}. Los permisos se comprueban con tu cuenta activa.</p></Panel> : module === "Inicio" && isAdmin ? <><WorkforceSummary onNavigate={laborNav}/><View/></> : <View/>
            ) : (
              <p>Este módulo no está disponible para este perfil.</p>
            )}
            <footer className="a-page-footer"><Link href="/admin/inspeccion">Consulta autorizada de registros</Link>
              <span>Germans Moya · Área privada</span>
            </footer>
          </div>
        </div>
        <nav className="a-mobile-dock" aria-label="Accesos rápidos móvil">
          <button aria-current={module==="Inicio"?"page":undefined} onClick={() => nav("Inicio")}>
            <LayoutDashboard size={19} />
            Inicio
          </button>
          <button aria-current={module==="Agenda"?"page":undefined} onClick={() => nav("Agenda")}>
            <CalendarDays size={19} />
            Agenda
          </button>
          {isAdmin && <button onClick={() => nav("Presupuestos")} aria-current={module==="Presupuestos"?"page":undefined}>
            <FileText size={19} />
            Presupuestos
          </button>}
          <button aria-current={module===(isAdmin?"CRM y clientes":"Personal")?"page":undefined} onClick={() => nav(isAdmin?"CRM y clientes":"Personal")}>
            {isAdmin?<Users size={19}/>:<Clock3 size={19}/>}
            {isAdmin?"Clientes":"Equipo"}
          </button>
          <button aria-current={module===(isAdmin?"Facturación":"Obras")?"page":undefined} onClick={() => nav(isAdmin?"Facturación":"Obras")}>
            {isAdmin?<FileCheck2 size={19}/>:<BriefcaseBusiness size={19}/>}
            {isAdmin?"Facturas":"Tareas"}
          </button>
        </nav>
      </main>
      <EditorDialog editor={editor} close={() => setEditor(null)} />
      <Printable
        item={printItem}
        state={demo.state}
        close={() => setPrintItem(null)}
      />
    </AdminContext.Provider>
  )
}
