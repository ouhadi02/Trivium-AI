import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Activity, ArrowRight, Bell, BookOpen, ChartNoAxesColumn, ChevronDown, ChevronRight, CircleCheck, Clock3, FolderOpen, FolderPlus, History,
  LayoutDashboard, MessageCircleQuestionMark, Scale, SearchCheck, TriangleAlert, Users, X,
} from 'lucide-react'
import { demoPortfolio, type Portfolio } from './api'
import { HttpApi, SignInNeeded, type Account, type Summary } from './api/http'
import { date, risks } from './model'
import { amount, missing, Remote, timestamp, useAction, Waiting } from './remote'
import type { Command } from './commands'
import Assistant from './Assistant'
import Head from './Head'
import Tools from './Tools'
import { Brand } from './Brand'
import { Doubts, Export, Money, Spotlight, Suppliers } from './Insights'
import Landing from './Landing'
import { AiStatus, HealthView, RulesView } from './System'
import Case from './Case'
import { Pieces } from './Pieces'
import { groupOf, groupOrder, groups, labelOf, reason, toneOf, type Group } from './states'

const Parcours = lazy(() => import('./Parcours'))
const Quality = lazy(() => import('./Quality'))

type Entry = readonly [path: string, label: string, icon: typeof LayoutDashboard]
type Menu = readonly (readonly [title: string, entries: readonly Entry[]])[]

/** Le même menu pour tout le monde ; l’administration s’ajoute pour qui en a besoin. */
const work: Menu[number] = ['Travail', [
  ['/cockpit', 'Tableau de bord', LayoutDashboard], ['/dossiers', 'Dossiers', FolderOpen],
  ['/contrats', 'Contrats', BookOpen], ['/assistant', 'Assistant', MessageCircleQuestionMark],
]]
const trust: readonly Entry[] = [['/regles', 'Règles appliquées', Scale], ['/qualite', 'Qualité de l’IA', ChartNoAxesColumn]]
const journal: Entry = ['/journal', 'Journal', History]
const menus: Record<Account['role'], Menu> = {
  analyste: [work, ['Contrôle', trust]],
  approbateur: [work, ['Contrôle', [...trust, journal]]],
  admin: [work, ['Contrôle', trust], ['Administration', [['/sante', 'État du système', Activity], ['/utilisateurs', 'Utilisateurs', Users], journal]]],
}

const StatusBadge = ({ status }: { status: string }) => <span className="badge" data-tone={toneOf(status)}>{labelOf(status)}</span>

/** Avec `page`, seul le contenu est remplacé : le menu reste utilisable. */
class Boundary extends Component<{ children: ReactNode; page?: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (this.state.failed && this.props.page) return <div className="sheet stack empty" role="alert">
      <h1>Cette page n’a pas pu s’afficher</h1>
      <p>Vos dossiers sont intacts. Rechargez la page, ou ouvrez-en une autre dans le menu.</p>
      <button className="primary" onClick={() => location.reload()}>Recharger la page</button>
    </div>
    return this.state.failed
      ? <main><h1>Affichage impossible</h1><a href="/cockpit">Revenir au tableau de bord</a></main>
      : this.props.children
  }
}

export default function Connected() {
  const { pathname } = useLocation()
  const [role, setRole] = useState<Account['role']>(() => {
    const saved = sessionStorage.getItem('connected_role')
    return saved === 'admin' || saved === 'approbateur' ? saved : 'analyste'
  })
  const [account, setAccount] = useState<Account>()
  const [landingData, setLandingData] = useState<Portfolio>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const navigate = useNavigate()
  /** « Demandé » : la plateforme exige un compte ; « ouvert » : la personne s’est connectée. */
  const [session, setSession] = useState<'locale' | 'demandée' | 'ouverte'>('locale')
  const [api] = useState(() => new HttpApi(message => { setAccount(undefined); setSession('demandée'); setError(message) }))

  useEffect(() => {
    demoPortfolio().then(setLandingData).catch(() => {})
  }, [])

  useEffect(() => {
    let active = true
    setError('')
    api.switchRole(role).then(
      acc => { if (active) setAccount(acc) },
      e => {
        if (!active) return
        if (e instanceof SignInNeeded) setSession('demandée')
        else setError(e instanceof Error ? e.message : 'Plateforme locale indisponible.')
      },
    )
    return () => { active = false }
  }, [api, role, attempt])

  function changeRole(next: Account['role']) {
    sessionStorage.setItem('connected_role', next)
    setRole(next)
    if (!pathname.startsWith('/dossiers/')) navigate('/cockpit', { replace: true })
  }

  const items = useMemo(() => menus[role].flatMap(([, entries]) => entries), [role])

  const commands: Command[] = useMemo(() => [
    ...items.map(([path, label]) => [path, label] as const),
    ...(role === 'approbateur' ? [] : [['/nouveau', 'Nouveau dossier'] as const]),
    ...(role === 'admin' ? [] : [['/sante', 'État du système'] as const]),
    ['/', 'Présentation'],
  ], [items, role])

  const pageTitle = pathname === '/'
    ? 'Accueil'
    : pathname.startsWith('/dossiers/')
      ? pathname.endsWith('/parcours') ? 'Détail du traitement' : 'Dossier'
      : commands.find(([p]) => p === pathname)?.[1] ?? 'Tableau de bord'

  useEffect(() => {
    document.title = pageTitle + ' · Trivium AI'
  }, [pageTitle])

  if (pathname === '/') {
    return landingData ? (
      <Landing
        data={landingData}
        home="/cockpit"
        tools={<Tools list={commands}/>}
      />
    ) : <main className="landing" role="status">Chargement…</main>
  }

  const create = account?.permissions.includes('dossiers:creation')

  return <Boundary><div className="connected">
    {!account ? (
      <main className="signin"><div className="sheet stack">
        <Brand/>
        {session === 'demandée' ? <SignIn message={error} enter={async (email, password) => {
          const found = await api.login(email, password)
          setError('')
          setSession('ouverte')
          setRole(found.role)
          setAccount(found)
        }}/> : error ? <>
          <p role="alert">{error}</p>
          <button className="primary" onClick={() => setAttempt(a => a + 1)}>Réessayer</button>
        </> : <p role="status">Chargement de la plateforme locale…</p>}
      </div></main>
    ) : <>
      <aside>
        <Brand/>
        {create && <Link to="/nouveau" className="primary gold new-case"><FolderPlus size={17}/>Nouveau dossier</Link>}
        <nav aria-label="Menu principal">
          {menus[role].map(([group, entries]) => <section key={group}>
            <small>{group}</small>
            {entries.map(([path, label, Icon]) => (
              <NavLink key={path} to={path}><Icon size={18}/>{label}</NavLink>
            ))}
          </section>)}
        </nav>
        <div className="aside-foot">
          <AiStatus api={api}/>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar"><Tools list={commands}/><Alerts api={api} decider={role === 'approbateur'} at={pathname}/>
          {session === 'ouverte' ? <p className="role-switch"><Avatar email={account.email}/>{account.email}
            <button type="button" onClick={() => { api.logout(); setAccount(undefined); setSession('demandée') }}>Se déconnecter</button></p>
          : <label className="role-switch"><Avatar email={role}/><span className="sr-only">Rôle</span>
            <select title="Pour essayer la plateforme avec un autre rôle" value={role} onChange={e => changeRole(e.target.value as Account['role'])}>
              <option value="analyste">Analyste</option>
              <option value="approbateur">Approbateur</option>
              <option value="admin">Administrateur</option>
            </select>
          </label>}
        </header>
        {import.meta.env.MODE === 'demo' && <p className="recorded" role="note">Démonstration : vous parcourez les réponses enregistrées de la vraie plateforme, sur des documents fictifs.</p>}
        <main><Boundary key={pathname} page><Suspense fallback={<Waiting/>}><Routes>
          <Route path="/cockpit" element={<Dashboard key={role} api={api} create={!!create} decider={role === 'approbateur'}/>}/>
          <Route path="/dossiers" element={<Cases key={role + '-d'} api={api} create={!!create}/>}/>
          <Route path="/contrats" element={<ContractsView key={role} api={api}/>}/>
          <Route path="/regles" element={<RulesView api={api}/>}/>
          <Route path="/sante" element={<HealthView api={api}/>}/>
          <Route path="/utilisateurs" element={<UsersView api={api} currentId={account.id}/>}/>
          {create && <Route path="/nouveau" element={<NewCase api={api}/>}/>}
          <Route path="/dossiers/:id" element={<Case key={role} api={api} account={account}/>}/>
          <Route path="/dossiers/:id/parcours" element={<Parcours api={api}/>}/>
          <Route path="/qualite" element={<Quality api={api}/>}/>
          <Route path="/assistant" element={<Assistant key={role} api={api}/>}/>
          <Route path="/journal" element={<Journal key={role} api={api}/>}/>
          <Route path="*" element={<Navigate to="/cockpit" replace/>}/>
        </Routes></Suspense></Boundary></main>
      </div>
    </>}
  </div></Boundary>
}

const Avatar = ({ email }: { email: string }) => <i className="avatar" aria-hidden="true">{email.slice(0, 2).toUpperCase()}</i>

/** Ce qui attend cette personne, le plus pressé d’abord. */
const pending = (rows: Summary[], decider: boolean) =>
  rows.filter(r => groupOf(r.status) !== (decider ? 'traiter' : 'approuver')).sort(byUrgency)

/** La cloche : les factures à contester ou à vérifier, depuis n’importe quelle page. */
function Alerts({ api, decider, at }: { api: HttpApi; decider: boolean; at: string }) {
  const [rows, setRows] = useState<Summary[]>([])
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let live = true
    api.portfolio().then(found => { if (live) setRows(pending(found, decider)) }, () => {})
    return () => { live = false }
  }, [api, decider, at])
  const label = rows.length ? `${rows.length} dossier${rows.length > 1 ? 's' : ''} en attente` : 'Aucun dossier en attente'
  return <div className="alerts">
    <button type="button" aria-label={label} title={label} popoverTarget="alertes"><Bell size={18}/>{!!rows.length && <b aria-hidden="true">{rows.length}</b>}</button>
    <div id="alertes" popover="auto" ref={list} onClick={e => { if ((e.target as Element).closest('a')) list.current?.hidePopover?.() }}>
      <p><b>{label}</b></p>
      <ul>{rows.slice(0, 5).map(r => <li key={r.id} data-tone={toneOf(r.status)}><Link to={'/dossiers/' + r.id}><b>{r.supplier}</b><small>{labelOf(r.status)}, {amount(r, 'symbol')}</small></Link></li>)}</ul>
      <Link to="/cockpit">Voir le tableau de bord</Link>
    </div>
  </div>
}

/** Demandé seulement quand la plateforme est ouverte depuis un autre poste. */
function SignIn({ message, enter }: { message: string; enter: (email: string, password: string) => Promise<void> }) {
  const { run, busy, notice } = useAction()
  return <form className="stack" onSubmit={e => {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    run('Connexion', () => enter(String(data.get('email')), String(data.get('password'))))
  }}>
    <h1>Connexion</h1>
    {message && !notice && <p role="alert">{message}</p>}
    <label>E-mail<input name="email" type="email" autoComplete="username" required autoFocus/></label>
    <label>Mot de passe<input name="password" type="password" autoComplete="current-password" required/></label>
    {notice}
    <button className="primary" disabled={busy}>Se connecter</button>
  </form>
}

const actions: Record<string, string> = {
  creation: 'Dossier créé', import: 'Pièce importée', verification: 'Vérification demandée', rapprochement: 'Contrôle lancé',
  decision: 'Décision prise', question: 'Question au contrat', assistant: 'Question à l’assistant', erreur: 'Erreur de traitement',
  'utilisateur.role': 'Rôle modifié',
}

/** Les filtres s’appliquent dès qu’on y touche : pas de bouton à chercher. */
function Filters({ journal = false }: { journal?: boolean }) {
  const [params, change] = useSearchParams()
  const form = useRef<HTMLFormElement>(null)
  const timer = useRef<number>(undefined)
  const apply = () => {
    window.clearTimeout(timer.current)
    const query = new URLSearchParams(journal ? undefined : { etat: params.get('etat') ?? '' })
    new FormData(form.current!).forEach((v, k) => query.set(k, String(v).trim()))
    ;[...query].forEach(([k, v]) => { if (!v) query.delete(k) })
    change(query, { replace: true })
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => {
    // Un lien ou le bouton « Retour » change l’adresse : les champs suivent, sauf celui qu’on est en train d’écrire.
    for (const field of form.current!.querySelectorAll<HTMLInputElement>('[name]'))
      if (field !== document.activeElement) field.value = params.get(field.name) ?? ''
  }, [params])
  const active = [...params.keys()].some(k => k !== 'page' && k !== 'etat')
  return <form ref={form} className="sheet flow filters" role="search" onSubmit={e => { e.preventDefault(); apply() }}
    onChange={e => {
      window.clearTimeout(timer.current)
      if ((e.target as unknown as HTMLInputElement).type === 'text') timer.current = window.setTimeout(apply, 300)
      else apply()
    }}>
    {journal ? <>
      <label>Action<select name="categorie" defaultValue={params.get('categorie') ?? ''}><option value="">Toutes</option>
        {Object.entries(actions).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label>Dossier<input type="text" name="dossier_id" placeholder="Fournisseur" defaultValue={params.get('dossier_id') ?? ''}/></label>
      <label>Personne<input type="text" name="acteur" placeholder="Adresse" defaultValue={params.get('acteur') ?? ''}/></label>
    </> : <>
      <label>Fournisseur<input type="text" name="fournisseur" placeholder="Rechercher un nom" autoComplete="off" defaultValue={params.get('fournisseur') ?? ''}/></label>
      <label>Risque<select name="risque" defaultValue={params.get('risque') ?? ''}>
        <option value="">Tous</option>{Object.entries(risks).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
    </>}
    {['debut', 'fin'].map(key => <label key={key}>{key === 'debut' ? 'Du' : 'Au'}
      <input type="date" name={key} defaultValue={params.get(key) ?? ''}/></label>)}
    {active && <button type="button" onClick={() => { (document.activeElement as HTMLElement | null)?.blur(); change({}) }}><X size={16}/>Tout effacer</button>}
  </form>
}

/** Un total par devise : additionner des euros et des dirhams n'aurait pas de sens. */
export function totals(rows: Pick<Summary, 'amount' | 'devise'>[]): string {
  const sums = new Map<string | null, number>()
  for (const r of rows) if (r.amount != null) sums.set(r.devise, (sums.get(r.devise) ?? 0) + r.amount)
  return [...sums].map(([devise, sum]) => amount({ amount: sum, devise }, 'symbol')).join('\n') || '—'
}

const icons: Record<Group, typeof Clock3> = { contester: TriangleAlert, verifier: SearchCheck, traiter: Clock3, approuver: CircleCheck }

const severity = ['low', 'medium', 'high', 'critical']
const byUrgency = (a: Summary, b: Summary) => groupOrder.indexOf(groupOf(a.status)) - groupOrder.indexOf(groupOf(b.status))
  || severity.indexOf(b.risk ?? '') - severity.indexOf(a.risk ?? '')

/** Les colonnes que l’on peut trier. Un montant ne se compare qu’à ceux de la même devise. */
const sorts: Record<string, (a: Summary, b: Summary) => number> = {
  Fournisseur: (a, b) => a.supplier.localeCompare(b.supplier, 'fr'),
  Situation: byUrgency,
  'Montant HT': (a, b) => (a.devise ?? '').localeCompare(b.devise ?? '') || (a.amount ?? -1) - (b.amount ?? -1),
  'Créé le': (a, b) => a.date.localeCompare(b.date),
}

function CaseTable({ rows }: { rows: Summary[] }) {
  const navigate = useNavigate()
  const [sort, setSort] = useState<{ by: string; up: boolean }>()
  const list = useMemo(() => sort ? [...rows].sort((a, b) => sorts[sort.by](a, b) * (sort.up ? 1 : -1)) : rows, [rows, sort])
  if (!rows.length) return <p>Aucun dossier pour ces critères.</p>
  return <table className="cases"><thead><tr>{['Fournisseur', 'Situation', 'Pièces', 'Montant HT', 'Créé le'].map(t =>
    <th key={t} scope="col" aria-sort={sort?.by === t ? sort.up ? 'ascending' : 'descending' : undefined}>{sorts[t]
      ? <button type="button" onClick={() => setSort(s => ({ by: t, up: s?.by === t ? !s.up : true }))}>{t}<ChevronDown size={14}/></button> : t}</th>)}
    <th><span className="sr-only">Ouvrir</span></th></tr></thead><tbody>
    {list.map(row => <tr key={row.id} onClick={e => {
      if ((e.target as Element).closest('a') || getSelection()?.toString()) return
      navigate('/dossiers/' + row.id)
    }}>
      <td><Link className="case-link" to={'/dossiers/' + row.id}><b>{row.supplier}</b></Link><small>{row.contrat ? 'Contrat ' + row.contrat : 'Sans contrat'}</small></td>
      <td><StatusBadge status={row.status}/><small>{reason(row)}</small></td>
      <td>{row.pieces ? <Pieces types={row.pieces}/> : '–'}</td>
      <td className="once num">{amount(row, 'symbol')}</td>
      <td className="once">{date(row.date)}</td>
      <td className="go"><ChevronRight size={18}/></td>
    </tr>)}
  </tbody></table>
}

const count = (rows: Summary[], group: Group) => rows.filter(r => groupOf(r.status) === group).length

/** De haut en bas : où en est-on, que faire maintenant, où est l’argent, d’où viennent les écarts. */
function Dashboard({ api, create, decider }: { api: HttpApi; create: boolean; decider: boolean }) {
  const load = useCallback(() => api.portfolio(), [api])
  return <Remote load={load} keep wait={<><Head title="Tableau de bord"/><Waiting/></>}>{rows => {
    if (!rows.length) return <><Head title="Tableau de bord"/><Empty create={create}/></>
    const waiting = pending(rows, decider), disputed = rows.filter(r => groupOf(r.status) === 'contester')
    const first = waiting.find(r => groupOf(r.status) === 'contester')
    return <>
      <Head title="Tableau de bord" text={`${rows.length} dossiers, ${waiting.length} en attente de votre part.`}><Export rows={rows}/></Head>
      <ul className="situations">{groupOrder.map(g => {
        const Icon = icons[g], { label, text } = groups[g]
        return <li key={g}><Link to={'/dossiers?etat=' + g} data-group={g}><span className="top"><i><Icon size={17}/></i>{label}</span><strong>{count(rows, g)}</strong>
          <small>{g === 'contester' && disputed.length ? totals(disputed).replace('\n', ' et ') + ' HT à ne pas payer.' : text}</small><ArrowRight className="to" size={17}/></Link></li>
      })}</ul>
      <div className="board">
        <section className="sheet todo"><div className="line"><h2>À faire maintenant</h2><Link to="/dossiers">Voir les {rows.length} dossiers</Link></div>
          {waiting.length ? <ol>{waiting.slice(0, 6).map(r => <li key={r.id} data-tone={toneOf(r.status)}>
            <div><b>{r.supplier}</b><small>{reason(r)}</small></div>
            <span className="num">{amount(r, 'symbol')}</span>
            <Link className="button" to={'/dossiers/' + r.id} aria-label={`${step(r, decider)} : ${r.supplier}`}>{step(r, decider)}<ArrowRight size={15}/></Link>
          </li>)}</ol> : <p>Rien ne vous attend : tous les dossiers sont prêts.</p>}
        </section>
        {first && <Spotlight api={api} row={first}/>}
      </div>
      <div className="insights">
        <section className="sheet"><h2>Montants HT par situation</h2><Money rows={rows}/></section>
        <section className="sheet"><h2>Écarts trouvés</h2><Bars list={['Prix', 'Quantité', 'Retard de livraison'].map((name, i) => [name, rows.reduce((s, r) => s + r.types[i], 0)])}/>
          <h3>Factures à contester par fournisseur</h3><Suppliers rows={rows}/></section>
        <section className="sheet"><h2>Lecture des pièces</h2><Doubts rows={rows}/></section>
      </div>
    </>
  }}</Remote>
}

const step = (r: Summary, decider: boolean) => {
  const group = groupOf(r.status)
  return group === 'contester' ? decider ? 'Décider' : 'Voir l’écart' : group === 'verifier' ? 'Vérifier' : group === 'traiter' ? 'Compléter' : 'Décider'
}

const Bars = ({ list }: { list: [string, number][] }) => {
  const most = Math.max(1, ...list.map(([, n]) => n))
  return <ul className="bars">{list.map(([name, n]) => <li key={name}><span>{name}</span><i><i style={{ width: 100 * n / most + '%' }}/></i><b>{n}</b></li>)}</ul>
}

const Empty = ({ create }: { create: boolean }) => <div className="sheet stack empty">
  <h2>Aucun dossier pour le moment</h2>
  <p>Un dossier réunit quatre PDF : la commande, la réception, la facture et le contrat.</p>
  {create && <Link className="primary" to="/nouveau">Créer le premier dossier</Link>}
</div>

function Cases({ api, create }: { api: HttpApi; create: boolean }) {
  const [params, setParams] = useSearchParams()
  const chosen = params.get('etat') as Group | null
  // La situation se filtre ici : chaque onglet garde ainsi son compte.
  const asked = useMemo(() => { const q = new URLSearchParams(params); q.delete('etat'); return q.toString() }, [params])
  const load = useCallback(() => api.portfolio(Object.fromEntries(new URLSearchParams(asked))), [api, asked])
  function choose(group: Group | null) {
    const next = new URLSearchParams(params)
    if (group) next.set('etat', group)
    else next.delete('etat')
    setParams(next)
  }
  return <>
    <Head title="Dossiers" text="Un dossier par facture. Ouvrez-le pour voir les écarts et leurs preuves."/>
    <Filters/>
    <Remote load={load} keep>{rows => {
      if (!rows.length && !params.size) return <Empty create={create}/>
      const shown = chosen ? rows.filter(r => groupOf(r.status) === chosen) : rows
      return <>
        <div className="tabs" role="group" aria-label="Filtrer par situation">
          <button type="button" aria-pressed={!chosen} onClick={() => choose(null)}>Tous <b>{rows.length}</b></button>
          {groupOrder.map(g => <button type="button" key={g} data-tone={groups[g].tone} aria-pressed={chosen === g} onClick={() => choose(g)}>{groups[g].label} <b>{count(rows, g)}</b></button>)}
          <Export rows={shown}/>
        </div>
        <div className="sheet scroll flush"><p className="sr-only" aria-live="polite">{shown.length} dossier{shown.length > 1 && 's'}</p><CaseTable rows={shown}/></div>
      </>
    }}</Remote>
  </>
}

function ContractsView({ api }: { api: HttpApi }) {
  const load = useCallback(() => api.portfolio(), [api])
  return <>
    <Head title="Contrats" text="Chaque contrat, le nombre de dossiers qui en dépendent et la situation du plus récent."/>
    <Remote load={load}>{rows => {
      const grouped = new Map<string, { supplier: string; contrat: string; count: number; latest: string; status: string }>()
      for (const r of rows) {
        const key = `${r.supplier}::${r.contrat ?? 'N/A'}`
        const cur = grouped.get(key)
        if (!cur) grouped.set(key, { supplier: r.supplier, contrat: r.contrat ?? missing, count: 1, latest: r.id, status: r.status })
        else cur.count += 1
      }
      const list = [...grouped.values()]
      return <div className="sheet scroll">
        {!list.length ? <p>Aucun fournisseur ou contrat enregistré pour le moment.</p> : (
          <table><thead><tr><th>Fournisseur</th><th>Contrat</th><th>Dossiers</th><th>Dernière situation</th><th>Actions</th></tr></thead><tbody>
            {list.map(item => <tr key={item.supplier + item.contrat}>
              <td><b>{item.supplier}</b></td>
              <td>{item.contrat}</td>
              <td>{item.count}</td>
              <td><StatusBadge status={item.status}/></td>
              <td className="links"><Link to={'/dossiers/' + item.latest}>Ouvrir le dossier</Link>{item.contrat !== missing && <Link to={'/assistant?contrat=' + item.contrat}>Poser une question</Link>}</td>
            </tr>)}
          </tbody></table>
        )}
      </div>
    }}</Remote>
  </>
}

const rights: Record<string, string> = {
  'dossiers:lecture': 'consulter', 'dossiers:creation': 'créer un dossier', 'dossiers:traitement': 'ajouter les pièces et lancer un contrôle',
  'dossiers:decision': 'décider', 'utilisateurs:gestion': 'gérer les comptes',
}

function UsersView({ api, currentId }: { api: HttpApi; currentId: string }) {
  const [refresh, setRefresh] = useState(0)
  const { run, busy, notice } = useAction()
  const load = useCallback(() => api.users(), [api, refresh])
  return <>
    <Head title="Utilisateurs" text="Qui prépare, qui approuve, qui administre."/>
    {notice}
    <Remote load={load}>{data => <div className="sheet scroll">
      <h2>{data.total} compte{data.total > 1 && 's'}</h2>
      <table><thead><tr><th>E-mail</th><th>Rôle</th><th>Peut</th><th>Statut</th></tr></thead><tbody>
        {data.items.map(u => <tr key={u.id}>
          <td><b>{u.email}</b>{u.id === currentId && <small>Compte en cours</small>}</td>
          <td>
            <select
              disabled={busy || u.id === currentId}
              value={u.role}
              onChange={e => run('Mise à jour du rôle', async () => {
                await api.updateUserRole(u.id, e.target.value as Account['role'])
                setRefresh(n => n + 1)
              })}
            >
              <option value="analyste">analyste</option>
              <option value="approbateur">approbateur</option>
              <option value="admin">admin</option>
            </select>
          </td>
          <td>{u.permissions.map(p => rights[p] ?? p).join(', ')}</td>
          <td>{u.active ? 'Actif' : 'Désactivé'}</td>
        </tr>)}
      </tbody></table>
    </div>}</Remote>
  </>
}

function NewCase({ api }: { api: HttpApi }) {
  const navigate = useNavigate()
  const { run, busy, notice } = useAction()
  const [known, setKnown] = useState<Summary[]>([])
  useEffect(() => { api.portfolio().then(setKnown).catch(() => {}) }, [api])
  const options = (values: (string | null)[]) => [...new Set(values)].filter(Boolean).map(v => <option key={v} value={v!}/>)
  return <><Head title="Nouveau dossier" text="Étape 1 sur 2. Vous ajouterez ensuite les quatre PDF : facture, commande, réception et contrat."/>
    <form className="sheet stack" onSubmit={e => {
      e.preventDefault()
      const fields = new FormData(e.currentTarget)
      run('Création', async () => {
        const item = await api.create({
          fournisseur: String(fields.get('fournisseur')).trim(), contrat: String(fields.get('contrat')).trim(),
          affectation_id: String(fields.get('affectation_id')).trim() || undefined,
        })
        navigate('/dossiers/' + item.id, { replace: true })
      })
    }}>
      <label>Fournisseur<input name="fournisseur" list="fournisseurs" maxLength={200} required/></label>
      <datalist id="fournisseurs">{options(known.map(r => r.supplier))}</datalist>
      <label>Référence du contrat<input name="contrat" list="contrats" pattern="[A-Za-z0-9_\-]{1,64}"
        title="Lettres, chiffres, tirets, sans espace" placeholder="CTR-FR-001" required/></label>
      <datalist id="contrats">{options(known.map(r => r.contrat))}</datalist>
      <details><summary>Choisir l’approbateur</summary>
        <label>Adresse de l’approbateur<input name="affectation_id" autoComplete="off"/>
          <small>Inutile s’il n’y a qu’un approbateur actif : il est choisi automatiquement.</small></label>
      </details>
      {notice}<button className="primary" disabled={busy}>Créer et ajouter les PDF</button>
    </form></>
}

function Journal({ api }: { api: HttpApi }) {
  const [params, change] = useSearchParams()
  const page = Number(params.get('page')) || 1
  const load = useCallback(() => api.journal(Object.fromEntries(params), page), [api, params, page])
  const go = (n: number) => change({ ...Object.fromEntries(params), page: String(n) })
  return <><Head title="Journal" text="Chaque action, sa date et la personne qui l’a faite."/><Filters journal/>
    <Remote load={load} keep>{data => <div className="sheet scroll">
      <div className="heading"><h2>{data.total} événements</h2>
        <div className="flow"><button disabled={page <= 1} onClick={() => go(page - 1)}>Précédent</button>
          <button disabled={page * data.page_size >= data.total} onClick={() => go(page + 1)}>Suivant</button></div>
      </div>
      <table><thead><tr><th>Date</th><th>Action</th><th>Dossier</th><th>Personne</th></tr></thead>
        <tbody>{data.items.map(event => <tr key={event.id}><td className="once">{timestamp(event.created_at)}</td><td>{actions[event.action] ?? event.action}</td>
          <td>{event.dossier_id ? <Link to={'/dossiers/' + event.dossier_id} title={event.dossier_id}>{event.fournisseur ?? 'N° ' + event.dossier_id.slice(0, 8)}</Link> : missing}{event.contrat && <small>{event.contrat}</small>}</td>
          <td>{event.personne ?? event.user_id?.slice(0, 8) ?? missing}</td></tr>)}</tbody></table>
    </div>}</Remote></>
}
