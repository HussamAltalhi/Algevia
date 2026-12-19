// Algevia 3.5 Release P (D-78): CS28 software design principles — code sketches (the same pseudo-code style as the
// other CS categories, names varied over eight domains) matched to the textbook concept they show.
// Levels: 1 SOLID (which principle a sketch violates: matching, or one choice), 2 design patterns (Strategy, Observer,
// Factory Method, Adapter, Decorator, Singleton, Composite, Command: matching or choice), 3 coupling and cohesion
// (ordering the standard taxonomies; matching module pairs to coupling types), 4 class-diagram facts (which
// statements about inheritance, composition and multiplicities are true: multiple selection), 5 refactoring (which
// refactoring removes the smell in a sketch: matching or choice).
// Answer forms: match, choice, order, multi. Every sketch is a template id + a domain; the code is stored in `data`.
// verify() re-renders every sketch from its template and domain, recomputes the answer from a rule table written
// apart from the generator's lists (template family → concept), checks that the options are distinct and that no
// distractor is acceptable too (refactorings: a table of other refactorings that could also apply, never shown
// beside the answer); class-diagram facts are recomputed by a transitive closure (Floyd–Warshall) and a scan of the
// relations; orders by pairwise comparison with the standard scales.
import type { Rng } from '../../../core/rng.ts';
import type { Difficulty, Exercise } from '../../../core/types.ts';
import type { Diagram } from '../../../core/diagram.ts';
import { runChecks, type CategoryEngine, type Draft } from '../../math/common.ts';
import { choice, codeTex, optionsTex, tt } from '../common.ts';
import { listTex, matchAnswer, multiAnswer, orderAnswer, type ChoiceOption } from '../forms.ts';

// ------------------------------------------------------------------ domains
interface Dom {
  E: string;
  e: string;
  Rep: string;
  Base: string;
  Sub: string;
  verb: string;
  arg: string;
  kinds: [string, string, string];
  fn: string;
  S1: string;
  S2: string;
  B: string;
}
export const DOMAINS: Record<string, Dom> = {
  shop: {
    E: 'Order',
    e: 'order',
    Rep: 'Invoice',
    Base: 'PaymentMethod',
    Sub: 'GiftCard',
    verb: 'refund',
    arg: 'amount',
    kinds: ['card', 'cash', 'voucher'],
    fn: 'fee',
    S1: 'Book',
    S2: 'Toy',
    B: 'Product',
  },
  library: {
    E: 'Loan',
    e: 'loan',
    Rep: 'Receipt',
    Base: 'LibraryItem',
    Sub: 'ReferenceBook',
    verb: 'lend',
    arg: 'days',
    kinds: ['book', 'dvd', 'magazine'],
    fn: 'loanDays',
    S1: 'Novel',
    S2: 'Comic',
    B: 'Title',
  },
  hospital: {
    E: 'Visit',
    e: 'visit',
    Rep: 'Discharge',
    Base: 'Appointment',
    Sub: 'WalkIn',
    verb: 'reschedule',
    arg: 'days',
    kinds: ['child', 'adult', 'senior'],
    fn: 'charge',
    S1: 'Nurse',
    S2: 'Surgeon',
    B: 'Staff',
  },
  school: {
    E: 'Enrollment',
    e: 'enrollment',
    Rep: 'Transcript',
    Base: 'Course',
    Sub: 'ArchivedCourse',
    verb: 'enroll',
    arg: 'credits',
    kinds: ['exam', 'project', 'quiz'],
    fn: 'weight',
    S1: 'Lecture',
    S2: 'Seminar',
    B: 'Session',
  },
  game: {
    E: 'Match',
    e: 'match',
    Rep: 'Scoreboard',
    Base: 'Unit',
    Sub: 'Tower',
    verb: 'move',
    arg: 'steps',
    kinds: ['sword', 'bow', 'staff'],
    fn: 'damage',
    S1: 'Knight',
    S2: 'Archer',
    B: 'Hero',
  },
  bank: {
    E: 'Transfer',
    e: 'transfer',
    Rep: 'Statement',
    Base: 'Account',
    Sub: 'FixedDeposit',
    verb: 'withdraw',
    arg: 'amount',
    kinds: ['savings', 'checking', 'business'],
    fn: 'interest',
    S1: 'Teller',
    S2: 'Auditor',
    B: 'Employee',
  },
  travel: {
    E: 'Booking',
    e: 'booking',
    Rep: 'Itinerary',
    Base: 'Ticket',
    Sub: 'PromoTicket',
    verb: 'cancel',
    arg: 'fee',
    kinds: ['train', 'bus', 'plane'],
    fn: 'price',
    S1: 'Hotel',
    S2: 'Hostel',
    B: 'Lodging',
  },
  media: {
    E: 'Track',
    e: 'track',
    Rep: 'Playlist',
    Base: 'Stream',
    Sub: 'LiveStream',
    verb: 'seek',
    arg: 'seconds',
    kinds: ['mp3', 'flac', 'wav'],
    fn: 'decode',
    S1: 'Song',
    S2: 'Podcast',
    B: 'Media',
  },
};
const DOM_KEYS = Object.keys(DOMAINS);

// ------------------------------------------------------------------ sketches: template id → lines
const I = '    ';
export const SKETCH: Record<string, (d: Dom) => string[]> = {
  // SOLID
  srp1: (d) => [
    `class ${d.Rep}:`,
    `${I}computeTotal()`,
    `${I}renderHtml()`,
    `${I}saveToDatabase()`,
    `${I}emailTo(address)`,
  ],
  srp2: (d) => [
    `class ${d.E}Manager:`,
    `${I}validate(${d.e})`,
    `${I}writeToFile(${d.e}, path)`,
    `${I}sendSms(${d.e}, phone)`,
  ],
  srp3: (d) => [`class ${d.E}:`, `${I}calculateCost()`, `${I}printReport()`, `${I}loadFromDisk(path)`],
  ocp1: (d) => [
    `function ${d.fn}(${d.e}):`,
    `${I}if ${d.e}.kind == "${d.kinds[0]}": return 1`,
    `${I}if ${d.e}.kind == "${d.kinds[1]}": return 2`,
    `${I}if ${d.e}.kind == "${d.kinds[2]}": return 3`,
  ],
  ocp2: (d) => [
    `class ${d.Rep}Exporter:`,
    `${I}export(${d.e}, format):`,
    `${I}${I}switch format:`,
    `${I}${I}${I}case "csv": writeCsv(${d.e})`,
    `${I}${I}${I}case "xml": writeXml(${d.e})`,
    `${I}${I}${I}case "json": writeJson(${d.e})`,
  ],
  ocp3: (d) => [
    `class ${d.E}Notifier:`,
    `${I}notify(${d.e}, channel):`,
    `${I}${I}if channel == "email": sendEmail(${d.e})`,
    `${I}${I}else if channel == "sms": sendSms(${d.e})`,
    `${I}${I}else if channel == "push": sendPush(${d.e})`,
  ],
  lsp1: (d) => [
    `class ${d.Base}:`,
    `${I}${d.verb}(${d.arg}): ...`,
    `class ${d.Sub} extends ${d.Base}:`,
    `${I}${d.verb}(${d.arg}): throw UnsupportedOperation()`,
  ],
  lsp2: () => [
    'class Rectangle:',
    `${I}setWidth(w): width = w`,
    `${I}setHeight(h): height = h`,
    'class Square extends Rectangle:',
    `${I}setWidth(w): width = w; height = w`,
    `${I}setHeight(h): width = h; height = h`,
  ],
  lsp3: (d) => [
    `class ${d.Base}:`,
    `${I}${d.verb}(${d.arg}): requires ${d.arg} > 0`,
    `class ${d.Sub} extends ${d.Base}:`,
    `${I}${d.verb}(${d.arg}): requires ${d.arg} > 100`,
  ],
  isp1: (d) => [
    `interface ${d.E}Operations:`,
    `${I}create(); update(); delete(); export(); audit()`,
    `class ${d.E}Viewer implements ${d.E}Operations:`,
    `${I}export(): ...`,
    `${I}create(): pass`,
    `${I}update(): pass`,
    `${I}delete(): pass`,
    `${I}audit(): pass`,
  ],
  isp2: () => [
    'interface Machine:',
    `${I}print(doc); scan(doc); fax(doc)`,
    'class BasicPrinter implements Machine:',
    `${I}print(doc): ...`,
    `${I}scan(doc): pass`,
    `${I}fax(doc): pass`,
  ],
  isp3: () => [
    'interface Worker:',
    `${I}work(); eat(); sleep()`,
    'class Robot implements Worker:',
    `${I}work(): ...`,
    `${I}eat(): pass`,
    `${I}sleep(): pass`,
  ],
  dip1: (d) => [`class ${d.E}Service:`, `${I}store = new MySql${d.E}Store()`, `${I}save(${d.e}): store.insert(${d.e})`],
  dip2: (d) => [
    `class ${d.Rep}Job:`,
    `${I}run():`,
    `${I}${I}mailer = new SmtpMailer("mail.local")`,
    `${I}${I}mailer.send(build${d.Rep}())`,
  ],
  dip3: (d) => [
    `class ${d.E}Checkout:`,
    `${I}constructor():`,
    `${I}${I}this.gateway = new PayPalGateway()`,
    `${I}pay(${d.e}): this.gateway.charge(${d.e})`,
  ],
  // patterns
  strategy: (d) => [
    `interface ${d.E}Policy:`,
    `${I}apply(${d.e})`,
    `class ${d.E}Processor:`,
    `${I}policy: ${d.E}Policy`,
    `${I}setPolicy(p): policy = p`,
    `${I}process(${d.e}): return policy.apply(${d.e})`,
  ],
  observer: (d) => [
    `class ${d.E}Feed:`,
    `${I}listeners = []`,
    `${I}subscribe(l): listeners.add(l)`,
    `${I}publish(${d.e}):`,
    `${I}${I}for l in listeners: l.update(${d.e})`,
  ],
  factoryMethod: (d) => [
    `abstract class ${d.E}Desk:`,
    `${I}abstract make${d.E}()`,
    `${I}open():`,
    `${I}${I}x = make${d.E}()`,
    `${I}${I}x.start()`,
    `class Online${d.E}Desk extends ${d.E}Desk:`,
    `${I}make${d.E}(): return new Online${d.E}()`,
  ],
  adapter: (d) => [
    `class Legacy${d.Rep}System:`,
    `${I}readRaw(): ...`,
    `class ${d.Rep}Link implements ${d.Rep}Source:`,
    `${I}old: Legacy${d.Rep}System`,
    `${I}fetch(): return convert(old.readRaw())`,
  ],
  decorator: (d) => [
    `class Logged${d.E}Store implements ${d.E}Store:`,
    `${I}inner: ${d.E}Store`,
    `${I}constructor(inner): this.inner = inner`,
    `${I}save(${d.e}):`,
    `${I}${I}log("save")`,
    `${I}${I}inner.save(${d.e})`,
  ],
  singleton: (d) => [
    `class ${d.E}Registry:`,
    `${I}private static instance = null`,
    `${I}private constructor()`,
    `${I}static get():`,
    `${I}${I}if instance == null: instance = new ${d.E}Registry()`,
    `${I}${I}return instance`,
  ],
  composite: (d) => [
    `interface ${d.E}Part:`,
    `${I}cost()`,
    `class ${d.E}Group implements ${d.E}Part:`,
    `${I}children = []`,
    `${I}add(p: ${d.E}Part): children.add(p)`,
    `${I}cost(): return sum(c.cost() for c in children)`,
  ],
  command: (d) => [
    `class Cancel${d.E}Action implements Action:`,
    `${I}target: ${d.E}Desk`,
    `${I}execute(): target.cancel()`,
    `${I}undo(): target.restore()`,
    'class Toolbar:',
    `${I}press(a: Action): a.execute(); history.push(a)`,
  ],
  strategy2: (d) => [
    `class ${d.Rep}Sorter:`,
    `${I}compare: Comparator`,
    `${I}constructor(c): compare = c`,
    `${I}sort(list): mergeSort(list, compare)`,
    'interface Comparator:',
    `${I}less(a, b)`,
  ],
  observer2: (d) => [
    `class ${d.E}Monitor:`,
    `${I}watchers = []`,
    `${I}attach(w): watchers.add(w)`,
    `${I}changed():`,
    `${I}${I}for w in watchers: w.notify(this)`,
  ],
  factoryMethod2: (d) => [
    `abstract class ${d.Rep}Exporter:`,
    `${I}abstract newWriter()`,
    `${I}export(${d.e}):`,
    `${I}${I}w = newWriter()`,
    `${I}${I}w.write(${d.e})`,
    `class Pdf${d.Rep}Exporter extends ${d.Rep}Exporter:`,
    `${I}newWriter(): return new PdfWriter()`,
  ],
  adapter2: (d) => [
    `class Metric${d.E}Scale implements ${d.E}Scale:`,
    `${I}imperial: OldImperialScale`,
    `${I}weightKg(): return imperial.weightLb() * 0.4536`,
  ],
  decorator2: (d) => [
    `class Cached${d.Rep}Source implements ${d.Rep}Source:`,
    `${I}inner: ${d.Rep}Source`,
    `${I}cache = {}`,
    `${I}get(id):`,
    `${I}${I}if id not in cache: cache[id] = inner.get(id)`,
    `${I}${I}return cache[id]`,
  ],
  singleton2: (d) => [
    `class ${d.E}Config:`,
    `${I}private static INSTANCE = new ${d.E}Config()`,
    `${I}private constructor()`,
    `${I}static instance(): return INSTANCE`,
  ],
  composite2: (d) => [
    `interface ${d.Rep}Node:`,
    `${I}render()`,
    `class ${d.Rep}Section implements ${d.Rep}Node:`,
    `${I}parts = []`,
    `${I}add(n): parts.add(n)`,
    `${I}render(): for p in parts: p.render()`,
  ],
  command2: (d) => [
    `class Add${d.E}Op implements Undoable:`,
    `${I}store: ${d.E}Store`,
    `${I}item: ${d.E}`,
    `${I}run(): store.add(item)`,
    `${I}revert(): store.remove(item)`,
    'class History:',
    `${I}do(op): op.run(); stack.push(op)`,
    `${I}undoLast(): stack.pop().revert()`,
  ],
  // coupling (module pairs)
  cData1: (d) => [
    `module ${d.E}Pricing:`,
    `${I}total = Tax.compute(amount, rate)`,
    'module Tax:',
    `${I}compute(amount, rate): return amount * rate`,
  ],
  cData2: (d) => [
    `module ${d.Rep}Printer:`,
    `${I}n = Pages.count(lines, perPage)`,
    'module Pages:',
    `${I}count(lines, perPage): return (lines + perPage - 1) div perPage`,
  ],
  cStamp1: (d) => [
    `module ${d.E}Shipping:`,
    `${I}fee = Weight.charge(${d.e})`,
    'module Weight:',
    `${I}charge(${d.e}): return ${d.e}.weight * 2`,
  ],
  cStamp2: (d) => [
    `module ${d.Rep}Header:`,
    `${I}line = Format.title(${d.e})`,
    'module Format:',
    `${I}title(${d.e}): return upper(${d.e}.name)`,
  ],
  cControl1: (d) => [
    `module ${d.Rep}Job:`,
    `${I}Output.write(${d.e}, 2)`,
    'module Output:',
    `${I}write(${d.e}, mode):`,
    `${I}${I}if mode == 1: writeSummary(${d.e})`,
    `${I}${I}else: writeDetails(${d.e})`,
  ],
  cControl2: (d) => [
    `module ${d.E}Import:`,
    `${I}Parser.read(file, true)`,
    'module Parser:',
    `${I}read(file, strict):`,
    `${I}${I}if strict: rejectBadRows(file)`,
    `${I}${I}else: skipBadRows(file)`,
  ],
  cCommon1: (d) => [
    `global current${d.E}`,
    `module ${d.E}Entry:`,
    `${I}current${d.E} = load(id)`,
    `module ${d.Rep}View:`,
    `${I}show(current${d.E})`,
  ],
  cCommon2: (d) => [
    'global taxRate',
    'module Settings:',
    `${I}taxRate = 0.15`,
    `module ${d.Rep}Totals:`,
    `${I}total = subtotal * (1 + taxRate)`,
  ],
  cContent1: (d) => [`class ${d.E}:`, `${I}private status`, `module ${d.E}Cleanup:`, `${I}${d.e}.status = "closed"`],
  cContent2: (d) => [
    `class ${d.Rep}Cache:`,
    `${I}private entries`,
    `module ${d.Rep}Reset:`,
    `${I}cache.entries.clear()`,
  ],
  cData3: (d) => [
    `module ${d.E}Dates:`,
    `${I}days = Calendar.between(start, end)`,
    'module Calendar:',
    `${I}between(start, end): return end - start`,
  ],
  cStamp3: (d) => [
    `module ${d.E}Mailer:`,
    `${I}to = Contacts.emailOf(customer)`,
    'module Contacts:',
    `${I}emailOf(customer): return customer.email`,
  ],
  cControl3: (d) => [
    `module ${d.Rep}Sort:`,
    `${I}Sorter.sort(rows, 1)`,
    'module Sorter:',
    `${I}sort(rows, mode):`,
    `${I}${I}if mode == 0: ascending(rows)`,
    `${I}${I}else: descending(rows)`,
  ],
  cCommon3: (d) => [
    `global ${d.e}Count`,
    `module ${d.E}Desk:`,
    `${I}${d.e}Count = ${d.e}Count + 1`,
    `module ${d.Rep}Stats:`,
    `${I}print(${d.e}Count)`,
  ],
  cContent3: (d) => [`class ${d.Base}:`, `${I}private limit`, `module ${d.E}Override:`, `${I}${d.e}.account.limit = 0`],
  // refactoring (smells)
  rExtractMethod: (d) => [
    `function print${d.Rep}(${d.e}):`,
    `${I}# header`,
    `${I}print("${d.Rep}", ${d.e}.id)`,
    `${I}# lines`,
    `${I}for line in ${d.e}.lines: print(line.name, line.price)`,
    `${I}# totals`,
    `${I}t = 0`,
    `${I}for line in ${d.e}.lines: t = t + line.price`,
    `${I}print(t)`,
  ],
  rMagicNumber: (d) => [
    `function late${d.E}Fee(${d.e}):`,
    `${I}if ${d.e}.days > 14:`,
    `${I}${I}return ${d.e}.days * 0.25`,
    `${I}return 0`,
  ],
  rPolymorphism: (d) => [
    `function ${d.fn}(${d.e}):`,
    `${I}switch ${d.e}.kind:`,
    `${I}${I}case "${d.kinds[0]}": return base(${d.e}) * 2`,
    `${I}${I}case "${d.kinds[1]}": return base(${d.e}) + 5`,
    `${I}${I}case "${d.kinds[2]}": return base(${d.e}) - 1`,
  ],
  rMoveMethod: (d) => [`class ${d.Rep}Printer:`, `${I}lineTotal(item): return item.price * item.qty - item.discount`],
  rHideDelegate: (d) => [`city = ${d.e}.getCustomer().getAddress().getCity()`],
  rParameterObject: (d) => [
    `function book${d.E}(startDay, startMonth, startYear, endDay, endMonth, endYear):`,
    `${I}...`,
  ],
  rPullUp: (d) => [
    `class ${d.S1} extends ${d.B}:`,
    `${I}label(): return name + " #" + code`,
    `class ${d.S2} extends ${d.B}:`,
    `${I}label(): return name + " #" + code`,
  ],
  rMiddleMan: (d) => [
    `class ${d.E}Manager:`,
    `${I}open(x): return repo.open(x)`,
    `${I}close(x): return repo.close(x)`,
    `${I}find(x): return repo.find(x)`,
  ],
  rRemoveParameter: (d) => [`function area(width, height, ${d.e}Color):`, `${I}return width * height`],
  rExtractClass: (d) => [
    `class ${d.S1}:`,
    `${I}name, email`,
    `${I}homeStreet, homeCity, homeZip`,
    `${I}workStreet, workCity, workZip`,
    `${I}sendTo${d.E}(...)`,
  ],
  rGuardClauses: (d) => [
    `function pay(${d.e}):`,
    `${I}if ${d.e}.active:`,
    `${I}${I}if not ${d.e}.blocked:`,
    `${I}${I}${I}if ${d.e}.balance > 0:`,
    `${I}${I}${I}${I}result = settle(${d.e})`,
    `${I}${I}${I}else: result = 0`,
    `${I}${I}else: result = -1`,
    `${I}else: result = -2`,
    `${I}return result`,
  ],
  rConsolidate: (d) => [
    `if ${d.e}.express:`,
    `${I}total = price * 2`,
    `${I}send(${d.e})`,
    'else:',
    `${I}total = price`,
    `${I}send(${d.e})`,
  ],
  rEncapsulate: (d) => [
    `class ${d.Base}:`,
    `${I}public balance`,
    `${d.e}.account.balance = ${d.e}.account.balance - 50`,
  ],
};

/** Concepts, in the order they are listed as options. */
const SOLID = ['srp', 'ocp', 'lsp', 'isp', 'dip'];
const SOLID_NAMES: Record<string, string> = {
  srp: 'Single Responsibility',
  ocp: 'Open/Closed',
  lsp: 'Liskov Substitution',
  isp: 'Interface Segregation',
  dip: 'Dependency Inversion',
};
const PATTERNS = ['strategy', 'observer', 'factoryMethod', 'adapter', 'decorator', 'singleton', 'composite', 'command'];
const PATTERN_NAMES: Record<string, string> = {
  strategy: 'Strategy',
  observer: 'Observer',
  factoryMethod: 'Factory Method',
  adapter: 'Adapter',
  decorator: 'Decorator',
  singleton: 'Singleton',
  composite: 'Composite',
  command: 'Command',
};
/** loosest (best) → tightest (worst) */
const COUPLING = ['data', 'stamp', 'control', 'external', 'common', 'content'];
/** weakest (worst) → strongest (best) */
const COHESION = ['coincidental', 'logical', 'temporal', 'procedural', 'communicational', 'sequential', 'functional'];
const REFACTORINGS = [
  'rExtractMethod',
  'rMagicNumber',
  'rPolymorphism',
  'rMoveMethod',
  'rHideDelegate',
  'rParameterObject',
  'rPullUp',
  'rMiddleMan',
  'rRemoveParameter',
  'rExtractClass',
  'rGuardClauses',
  'rConsolidate',
  'rEncapsulate',
];
const REFACTOR_NAMES: Record<string, string> = {
  rExtractMethod: 'Extract Method',
  rMagicNumber: 'Replace Magic Number with Symbolic Constant',
  rPolymorphism: 'Replace Conditional with Polymorphism',
  rMoveMethod: 'Move Method',
  rHideDelegate: 'Hide Delegate',
  rParameterObject: 'Introduce Parameter Object',
  rPullUp: 'Pull Up Method',
  rMiddleMan: 'Remove Middle Man',
  rRemoveParameter: 'Remove Parameter',
  rExtractClass: 'Extract Class',
  rGuardClauses: 'Replace Nested Conditional with Guard Clauses',
  rConsolidate: 'Consolidate Duplicate Conditional Fragments',
  rEncapsulate: 'Encapsulate Field',
};
/** other refactorings that could also be argued for a smell: never shown beside it */
const ALSO: Record<string, string[]> = {
  rExtractMethod: [],
  rMagicNumber: [],
  rPolymorphism: [],
  rMoveMethod: ['rExtractMethod'],
  rHideDelegate: [],
  rParameterObject: ['rExtractClass'],
  rPullUp: ['rExtractMethod'],
  rMiddleMan: [],
  rRemoveParameter: [],
  rExtractClass: ['rParameterObject'],
  rGuardClauses: ['rExtractMethod'],
  rConsolidate: [],
  rEncapsulate: [],
};
const opt = (text: string): ChoiceOption => ({ tex: `\\text{${text}}`, text });
const conceptOf = (t: string) => t.replace(/\d+$/, '');
const cNames: Record<string, string> = {
  cData: 'data',
  cStamp: 'stamp',
  cControl: 'control',
  cCommon: 'common',
  cContent: 'content',
};

export interface Sketch {
  t: string;
  d: string;
  code: string[];
}
type Kind =
  | 'solidMatch'
  | 'solidChoice'
  | 'patternMatch'
  | 'patternChoice'
  | 'couplingOrder'
  | 'cohesionOrder'
  | 'couplingMatch'
  | 'classFacts'
  | 'refactorMatch'
  | 'refactorChoice';
type Rel = [string, string, string, string, string];
type Stmt = [string, string, string, string];
export interface DesignData {
  kind: Kind;
  sketches?: Sketch[];
  /** the option labels shown (right list or choices), in order */
  options?: string[];
  /** order questions: the items as shown */
  items?: string[];
  /** class diagram: [type, A, multiplicity at A, B, multiplicity at B] — type assoc | comp | aggr | inherit */
  rels?: Rel[];
  /** statements: [predicate, X, Y, value] — isA | owns | min | max (value '' for isA and owns) */
  stmts?: Stmt[];
  diagram?: Diagram;
}
const LEVEL: Record<Kind, Difficulty> = {
  solidMatch: 1,
  solidChoice: 1,
  patternMatch: 2,
  patternChoice: 2,
  couplingOrder: 3,
  cohesionOrder: 3,
  couplingMatch: 3,
  classFacts: 4,
  refactorMatch: 5,
  refactorChoice: 5,
};

// ------------------------------------------------------------------ the generator's label of a sketch
const LABEL_OF = (t: string): string => {
  const c = conceptOf(t);
  if (c in cNames) return cNames[c];
  return c;
};
const NAME_OF = (label: string) => SOLID_NAMES[label] ?? PATTERN_NAMES[label] ?? REFACTOR_NAMES[label] ?? label;

const sketchOf = (rng: Rng, t: string): Sketch => {
  const d = rng.pick(DOM_KEYS);
  return { t, d, code: SKETCH[t](DOMAINS[d]) };
};
const ids = (prefix: string) => Object.keys(SKETCH).filter((k) => conceptOf(k) === prefix);
const numberedCode = (sk: Sketch[]) =>
  `\\begin{array}{l}${sk.map((s, i) => `${i + 1}.\\\\ ${codeTex(s.code)}`).join(' \\\\[6pt] ')}\\end{array}`;
const plain = (sk: Sketch[]) => sk.map((s, i) => `${i + 1}. ${s.code.map((l) => l.trim()).join(' | ')}`).join(' // ');
const canon = (sk: Sketch[]) =>
  sk
    .map((s) => s.code.join('\n'))
    .sort()
    .join('\n--\n');

function matchDraft(kind: Kind, sk: Sketch[], labels: string[], stepKind: (label: string) => string): Draft | null {
  const right = labels.map((l) => opt(NAME_OF(l)));
  const left = sk.map((_, i) => ({ tex: String(i + 1), text: String(i + 1) }));
  const map = sk.map((s) => labels.indexOf(LABEL_OF(s.t)));
  if (map.some((k) => k < 0)) return null;
  const ans = matchAnswer(left, right, map);
  return {
    subcategory: kind,
    difficulty: LEVEL[kind],
    question: {
      latex: `\\begin{array}{l}${numberedCode(sk)}\\\\[8pt]${listTex(right)}\\end{array}`,
      plainText: `${plain(sk)} — ${right.map((o) => o.text).join(' / ')}`,
      instructionKey: `q.design.${kind}`,
    },
    data: { kind, sketches: sk, options: labels } satisfies DesignData,
    answer: ans,
    solutionSteps: [
      ...sk.map((s, i) => ({ k: stepKind(LABEL_OF(s.t)), p: { i: i + 1 }, tex: right[map[i]].tex })),
      { k: 'result', tex: ans.latex },
    ],
    canonical: `${kind}|${canon(sk)}|${labels.join(',')}`,
  };
}
function choiceDraft(kind: Kind, s: Sketch, labels: string[], stepKind: (label: string) => string): Draft | null {
  const options = labels.map((l) => opt(NAME_OF(l)));
  const k = labels.indexOf(LABEL_OF(s.t));
  if (k < 0) return null;
  const ans = choice(options, k);
  return {
    subcategory: kind,
    difficulty: LEVEL[kind],
    question: {
      latex: `\\begin{array}{l}${codeTex(s.code)}\\\\[8pt]${optionsTex(options)}\\end{array}`,
      plainText: `${s.code.map((l) => l.trim()).join(' | ')} — ${options.map((o) => o.text).join(' / ')}`,
      instructionKey: `q.design.${kind}`,
    },
    data: { kind, sketches: [s], options: labels } satisfies DesignData,
    answer: ans,
    solutionSteps: [
      { k: stepKind(LABEL_OF(s.t)), p: { i: 1 }, tex: options[k].tex },
      { k: 'result', tex: ans.latex },
    ],
    canonical: `${kind}|${s.code.join('\n')}|${[...labels].sort().join(',')}`,
  };
}

function genSolid(rng: Rng, kind: 'solidMatch' | 'solidChoice'): Draft | null {
  if (kind === 'solidChoice')
    return choiceDraft(
      kind,
      sketchOf(rng, rng.pick(Object.keys(SKETCH).filter((k) => SOLID.includes(conceptOf(k))))),
      SOLID,
      (l) => `design.${l}`,
    );
  const ps = rng.shuffle([...SOLID]).slice(0, 3);
  return matchDraft(
    kind,
    ps.map((p) => sketchOf(rng, rng.pick(ids(p)))),
    SOLID,
    (l) => `design.${l}`,
  );
}
function genPattern(rng: Rng, kind: 'patternMatch' | 'patternChoice'): Draft | null {
  if (kind === 'patternChoice') {
    const p = rng.pick(PATTERNS);
    const labels = rng.shuffle([p, ...rng.shuffle(PATTERNS.filter((x) => x !== p)).slice(0, rng.int(3, 4))]);
    return choiceDraft(kind, sketchOf(rng, rng.pick(ids(p))), labels, (l) => `design.${l}`);
  }
  const ps = rng.shuffle([...PATTERNS]).slice(0, 3);
  return matchDraft(
    kind,
    ps.map((p) => sketchOf(rng, rng.pick(ids(p)))),
    PATTERNS,
    (l) => `design.${l}`,
  );
}
function genCoupling(rng: Rng, kind: 'couplingOrder' | 'cohesionOrder' | 'couplingMatch'): Draft | null {
  if (kind === 'couplingMatch') {
    const cs = rng.shuffle(Object.keys(cNames)).slice(0, 3);
    return matchDraft(
      kind,
      cs.map((c) => sketchOf(rng, rng.pick(ids(c)))),
      COUPLING,
      (l) => `design.coupling.${l}`,
    );
  }
  const scale = kind === 'couplingOrder' ? COUPLING : COHESION;
  const n = rng.int(4, scale.length);
  const chosen = rng.shuffle([...scale]).slice(0, n);
  const items = chosen.map((c) => opt(c));
  const order = [...chosen].sort((a, b) => scale.indexOf(a) - scale.indexOf(b)).map((c) => chosen.indexOf(c));
  if (order.every((k, i) => k === i)) return null;
  const ans = orderAnswer(items, order);
  return {
    subcategory: kind,
    difficulty: 3,
    question: {
      latex: listTex(items),
      plainText: chosen.join(' / '),
      instructionKey: `q.design.${kind}`,
    },
    data: { kind, items: chosen } satisfies DesignData,
    answer: ans,
    solutionSteps: [
      {
        k: `design.${kind === 'couplingOrder' ? 'couplingScale' : 'cohesionScale'}`,
        tex: scale.map((c) => `\\text{${c}}`).join(' < '),
      },
      { k: 'result', tex: ans.latex },
    ],
    canonical: `${kind}|${[...chosen].sort().join(',')}`,
  };
}
function genRefactor(rng: Rng, kind: 'refactorMatch' | 'refactorChoice'): Draft | null {
  const n = kind === 'refactorMatch' ? 3 : 1;
  const smells = rng.shuffle([...REFACTORINGS]).slice(0, n);
  const banned = new Set(smells.flatMap((s) => ALSO[s]));
  if (smells.some((s) => banned.has(s))) return null;
  const extra = rng
    .shuffle(REFACTORINGS.filter((r) => !smells.includes(r) && !banned.has(r)))
    .slice(0, kind === 'refactorMatch' ? rng.int(2, 3) : rng.int(3, 4));
  const labels = rng.shuffle([...smells, ...extra]);
  if (kind === 'refactorChoice') return choiceDraft(kind, sketchOf(rng, smells[0]), labels, (l) => `design.${l}`);
  return matchDraft(
    kind,
    smells.map((s) => sketchOf(rng, s)),
    labels,
    (l) => `design.${l}`,
  );
}

// ------------------------------------------------------------------ level 4: class diagrams
interface Skeleton {
  classes: string[];
  rels: [string, string, string[], string, string[]][];
}
/** sensible class models; multiplicities are chosen from the alternatives listed */
const MODELS: Record<string, Skeleton> = {
  shop: {
    classes: ['Customer', 'Order', 'Item', 'Product', 'Premium', 'Cart', 'Gold'],
    rels: [
      ['assoc', 'Customer', ['1', '0..1'], 'Order', ['0..*', '1..*']],
      ['comp', 'Order', ['1'], 'Item', ['1..*', '0..*']],
      ['assoc', 'Item', ['0..*'], 'Product', ['1']],
      ['inherit', 'Premium', [''], 'Customer', ['']],
      ['aggr', 'Cart', ['0..*'], 'Product', ['0..*', '1..*']],
      ['inherit', 'Gold', [''], 'Premium', ['']],
    ],
  },
  library: {
    classes: ['Member', 'Loan', 'Copy', 'Book', 'Student', 'Library'],
    rels: [
      ['assoc', 'Member', ['1'], 'Loan', ['0..*', '0..5']],
      ['assoc', 'Loan', ['0..*', '0..1'], 'Copy', ['1']],
      ['comp', 'Book', ['1'], 'Copy', ['1..*', '0..*']],
      ['inherit', 'Student', [''], 'Member', ['']],
      ['aggr', 'Library', ['0..*', '1'], 'Book', ['0..*', '1..*']],
    ],
  },
  hospital: {
    classes: ['Patient', 'Visit', 'Doctor', 'Ward', 'Bed', 'Child', 'Infant'],
    rels: [
      ['assoc', 'Patient', ['1'], 'Visit', ['0..*', '1..*']],
      ['assoc', 'Visit', ['0..*'], 'Doctor', ['1', '1..2']],
      ['comp', 'Ward', ['1'], 'Bed', ['1..*', '2..*']],
      ['assoc', 'Bed', ['0..1'], 'Patient', ['0..1']],
      ['inherit', 'Child', [''], 'Patient', ['']],
      ['inherit', 'Infant', [''], 'Child', ['']],
    ],
  },
  school: {
    classes: ['Student', 'Course', 'Teacher', 'Lesson', 'Room', 'Graduate'],
    rels: [
      ['assoc', 'Student', ['0..*', '5..*'], 'Course', ['1..*', '0..*']],
      ['assoc', 'Teacher', ['1', '1..2'], 'Course', ['0..*', '1..*']],
      ['comp', 'Course', ['1'], 'Lesson', ['1..*', '0..*']],
      ['assoc', 'Lesson', ['0..*'], 'Room', ['1', '0..1']],
      ['inherit', 'Graduate', [''], 'Student', ['']],
    ],
  },
  game: {
    classes: ['Team', 'Player', 'Unit', 'Weapon', 'Archer', 'Map', 'Sniper'],
    rels: [
      ['aggr', 'Team', ['0..1', '0..*'], 'Player', ['1..*', '2..*']],
      ['comp', 'Player', ['1'], 'Unit', ['0..*', '1..*']],
      ['assoc', 'Unit', ['0..*'], 'Weapon', ['0..1', '1']],
      ['inherit', 'Archer', [''], 'Unit', ['']],
      ['assoc', 'Team', ['0..*'], 'Map', ['1']],
      ['inherit', 'Sniper', [''], 'Archer', ['']],
    ],
  },
  bank: {
    classes: ['Client', 'Account', 'Txn', 'Card', 'Savings', 'Branch'],
    rels: [
      ['assoc', 'Client', ['1..2', '1'], 'Account', ['0..*', '1..*']],
      ['comp', 'Account', ['1'], 'Txn', ['0..*']],
      ['assoc', 'Card', ['0..*', '0..2'], 'Account', ['1']],
      ['inherit', 'Savings', [''], 'Account', ['']],
      ['aggr', 'Branch', ['1', '0..1'], 'Account', ['0..*', '1..*']],
    ],
  },
  travel: {
    classes: ['Traveler', 'Trip', 'Leg', 'Flight', 'Seat', 'VipGuest'],
    rels: [
      ['assoc', 'Traveler', ['1', '1..*'], 'Trip', ['0..*']],
      ['comp', 'Trip', ['1'], 'Leg', ['1..*', '1..4']],
      ['assoc', 'Leg', ['0..*'], 'Flight', ['1']],
      ['comp', 'Flight', ['1'], 'Seat', ['1..*', '10..*']],
      ['inherit', 'VipGuest', [''], 'Traveler', ['']],
    ],
  },
  media: {
    classes: ['User', 'Playlist', 'Song', 'Album', 'Artist', 'Pro'],
    rels: [
      ['assoc', 'User', ['1'], 'Playlist', ['0..*', '1..*']],
      ['aggr', 'Playlist', ['0..*'], 'Song', ['0..*', '1..*']],
      ['comp', 'Album', ['1'], 'Song', ['1..*']],
      ['assoc', 'Album', ['0..*'], 'Artist', ['1..*', '1']],
      ['inherit', 'Pro', [''], 'User', ['']],
    ],
  },
};
const lower = (m: string) => m.split('..')[0];
const upper = (m: string) => m.split('..').at(-1)!;
const CONNECT: Record<string, string> = {
  assoc: '\\overline{\\qquad\\quad}',
  comp: '\\blacklozenge\\!\\overline{\\qquad\\quad}',
  aggr: '\\lozenge\\!\\overline{\\qquad\\quad}',
  inherit: '\\overline{\\qquad\\quad}\\!\\vartriangleright',
};
const mt = (c: string) => `\\mathtt{${c}}`;
const relTex = (r: Rel) => `${mt(r[1])} & ${r[2]} & ${CONNECT[r[0]]} & ${r[4]} & ${mt(r[3])}`;
const stmtText = (s: Stmt) =>
  s[0] === 'isA' || s[0] === 'owns' ? `${s[0]}(${s[1]}, ${s[2]})` : `${s[0]}(${s[1]}, ${s[2]}) = ${s[3]}`;
/** the superclass chain of c, c first */
function chain(rels: Rel[], c: string): string[] {
  const out = [c];
  for (;;) {
    const up = rels.find((r) => r[0] === 'inherit' && r[1] === out[out.length - 1]);
    if (!up) return out;
    out.push(up[3]);
  }
}
/** the relation (not inheritance) linking X or one of its superclasses to Y, with the class used */
function linkOf(rels: Rel[], x: string, y: string): { r: Rel; via: string; mult: string } | null {
  for (const c of chain(rels, x))
    for (const r of rels) {
      if (r[0] === 'inherit') continue;
      if (r[1] === c && r[3] === y) return { r, via: c, mult: r[4] };
      if (r[3] === c && r[1] === y) return { r, via: c, mult: r[2] };
    }
  return null;
}
function truth(rels: Rel[], s: Stmt): boolean {
  if (s[0] === 'isA') return s[1] !== s[2] && chain(rels, s[1]).includes(s[2]);
  if (s[0] === 'owns') return rels.some((r) => r[0] === 'comp' && r[1] === s[1] && r[3] === s[2]);
  const l = linkOf(rels, s[1], s[2]);
  return !!l && (s[0] === 'min' ? lower(l.mult) : upper(l.mult)) === s[3];
}
const MULTS = ['0..1', '1', '0..*', '1..*', '2..*', '0..5', '1..2'];
function genClassFacts(rng: Rng): Draft | null {
  const dom = rng.pick(Object.keys(MODELS));
  const m = MODELS[dom];
  const rels: Rel[] = m.rels.map(([t, a, ma, b, mb]) => [t, a, rng.pick(ma), b, rng.pick(mb)]);
  const classes = m.classes;
  const cands: Stmt[] = [];
  for (const x of classes)
    for (const y of classes) {
      if (x === y) continue;
      const ch = chain(rels, x);
      const linked = rels.some((r) => r[0] !== 'inherit' && ((r[1] === x && r[3] === y) || (r[1] === y && r[3] === x)));
      // isA: true chains, reversed chains, and classes linked otherwise (a part is not a kind of its whole)
      if (ch.includes(y) || chain(rels, y).includes(x) || linked) cands.push(['isA', x, y, '']);
      if (linked) cands.push(['owns', x, y, '']);
      const l = linkOf(rels, x, y);
      if (l) {
        for (const p of ['min', 'max'] as const) {
          const right = p === 'min' ? lower(l.mult) : upper(l.mult);
          cands.push([p, x, y, right]);
          const wrong = [...new Set(MULTS.map(p === 'min' ? lower : upper))].filter((v) => v !== right);
          cands.push([p, x, y, rng.pick(wrong)]);
        }
      }
    }
  const n = rng.int(5, 6);
  // spread over the predicates: at most two of each
  const picked: Stmt[] = [];
  for (const s of rng.shuffle(cands)) {
    if (picked.length >= n) break;
    if (picked.filter((p) => p[0] === s[0]).length >= 2) continue;
    if (picked.some((p) => p[0] === s[0] && p[1] === s[1] && p[2] === s[2])) continue;
    picked.push(s);
  }
  if (picked.length < n) return null;
  const truths = picked.map((s) => truth(rels, s));
  const ks = truths.flatMap((t, i) => (t ? [i] : []));
  if (ks.length < 1 || ks.length > n - 1) return null;
  const options = picked.map((s) => ({ tex: tt(stmtText(s)), text: stmtText(s) }));
  if (new Set(options.map((o) => o.text)).size !== n) return null;
  const ans = multiAnswer(options, ks);
  const diagram: Diagram = {
    kind: 'graph',
    directed: true,
    nodes: [...classes],
    edges: rels.map((r) => [
      classes.indexOf(r[1]),
      classes.indexOf(r[3]),
      r[0] === 'inherit' ? '▷' : `${r[2]}${r[0] === 'comp' ? '◆' : r[0] === 'aggr' ? '◇' : '—'}${r[4]}`,
    ]),
  };
  const evidence = (s: Stmt, t: boolean): string => {
    if (s[0] === 'isA')
      return t
        ? chain(rels, s[1])
            .slice(0, chain(rels, s[1]).indexOf(s[2]) + 1)
            .map(mt)
            .join(' \\to ')
        : '\\nexists';
    if (s[0] === 'owns') {
      const r = rels.find(
        (q) => q[0] !== 'inherit' && ((q[1] === s[1] && q[3] === s[2]) || (q[1] === s[2] && q[3] === s[1])),
      )!;
      return `\\begin{array}{ccccc}${relTex(r)}\\end{array}`;
    }
    const l = linkOf(rels, s[1], s[2])!;
    const via =
      l.via === s[1]
        ? ''
        : `${chain(rels, s[1])
            .slice(0, chain(rels, s[1]).indexOf(l.via) + 1)
            .map(mt)
            .join(' \\to ')}:\\ `;
    return `${via}${l.mult}`;
  };
  return {
    subcategory: 'classFacts',
    difficulty: 4,
    question: {
      latex: `\\begin{array}{c}\\begin{array}{ccccc}${rels.map(relTex).join(' \\\\ ')}\\end{array}\\\\[8pt]${listTex(options)}\\end{array}`,
      plainText: `${rels.map((r) => `${r[1]} ${r[2]} ${r[0]} ${r[4]} ${r[3]}`.replace(/ {2,}/g, ' ')).join('; ')} — ${options.map((o) => o.text).join(' / ')}`,
      instructionKey: 'q.design.classFacts',
    },
    data: { kind: 'classFacts', rels, stmts: picked, diagram } satisfies DesignData,
    answer: ans,
    solutionSteps: [
      ...picked.map((s, i) => ({
        k: `design.fact.${s[0]}`,
        p: { s: `(${'ABCDEFGH'[i]})` },
        tex: `${evidence(s, truths[i])} \\Rightarrow ${truths[i] ? '\\mathrm{true}' : '\\mathrm{false}'}`,
      })),
      { k: 'result', tex: ans.latex },
    ],
    canonical: `classFacts|${dom}|${JSON.stringify(rels)}|${picked.map(stmtText).sort().join(';')}`,
  };
}

function draft(rng: Rng, L: Difficulty): Draft | null {
  const r = rng.next();
  switch (L) {
    case 1:
      return genSolid(rng, r < 0.8 ? 'solidMatch' : 'solidChoice');
    case 2:
      return genPattern(rng, r < 0.8 ? 'patternMatch' : 'patternChoice');
    case 3:
      return genCoupling(rng, r < 0.6 ? 'couplingMatch' : r < 0.75 ? 'couplingOrder' : 'cohesionOrder');
    case 4:
      return genClassFacts(rng);
    case 5:
      return genRefactor(rng, r < 0.75 ? 'refactorMatch' : 'refactorChoice');
  }
}

// ================================================================== verify
/** the concept a template family shows, written as its own table (not from the generator's lists) */
const RULE: Record<string, string> = {
  srp: 'Single Responsibility',
  ocp: 'Open/Closed',
  lsp: 'Liskov Substitution',
  isp: 'Interface Segregation',
  dip: 'Dependency Inversion',
  strategy: 'Strategy',
  observer: 'Observer',
  factoryMethod: 'Factory Method',
  adapter: 'Adapter',
  decorator: 'Decorator',
  singleton: 'Singleton',
  composite: 'Composite',
  command: 'Command',
  cData: 'data',
  cStamp: 'stamp',
  cControl: 'control',
  cCommon: 'common',
  cContent: 'content',
  rExtractMethod: 'Extract Method',
  rMagicNumber: 'Replace Magic Number with Symbolic Constant',
  rPolymorphism: 'Replace Conditional with Polymorphism',
  rMoveMethod: 'Move Method',
  rHideDelegate: 'Hide Delegate',
  rParameterObject: 'Introduce Parameter Object',
  rPullUp: 'Pull Up Method',
  rMiddleMan: 'Remove Middle Man',
  rRemoveParameter: 'Remove Parameter',
  rExtractClass: 'Extract Class',
  rGuardClauses: 'Replace Nested Conditional with Guard Clauses',
  rConsolidate: 'Consolidate Duplicate Conditional Fragments',
  rEncapsulate: 'Encapsulate Field',
};
/** pairs (looser, tighter) / (weaker, stronger): every adjacent step of the two scales */
const PRECEDES: [string, string][] = [
  ['data', 'stamp'],
  ['stamp', 'control'],
  ['control', 'external'],
  ['external', 'common'],
  ['common', 'content'],
  ['coincidental', 'logical'],
  ['logical', 'temporal'],
  ['temporal', 'procedural'],
  ['procedural', 'communicational'],
  ['communicational', 'sequential'],
  ['sequential', 'functional'],
];
function before(a: string, b: string): boolean {
  // reachability along PRECEDES
  let frontier = [a];
  const seen = new Set<string>();
  while (frontier.length) {
    const next: string[] = [];
    for (const x of frontier)
      for (const [p, q] of PRECEDES)
        if (p === x && !seen.has(q)) {
          if (q === b) return true;
          seen.add(q);
          next.push(q);
        }
    frontier = next;
  }
  return false;
}
/** class-diagram facts by matrices: inheritance closure (Floyd–Warshall) and a scan of the relations */
function factsByMatrix(rels: Rel[], s: Stmt): boolean {
  const names = [...new Set(rels.flatMap((r) => [r[1], r[3]]))];
  const n = names.length;
  const ix = (c: string) => names.indexOf(c);
  const sub = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => i === j));
  for (const r of rels) if (r[0] === 'inherit') sub[ix(r[1])][ix(r[3])] = true;
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (sub[i][k] && sub[k][j]) sub[i][j] = true;
  const [p, x, y, v] = s;
  if (ix(x) < 0 || ix(y) < 0) return false;
  if (p === 'isA') return x !== y && sub[ix(x)][ix(y)];
  if (p === 'owns') return rels.some((r) => r[0] === 'comp' && r[1] === x && r[3] === y);
  const ends: string[] = [];
  for (const r of rels) {
    if (r[0] === 'inherit') continue;
    if (r[3] === y && sub[ix(x)][ix(r[1])]) ends.push(r[4]);
    if (r[1] === y && sub[ix(x)][ix(r[3])]) ends.push(r[2]);
  }
  if (ends.length !== 1) return false;
  const parts = ends[0].split('..');
  return (p === 'min' ? parts[0] : parts[parts.length - 1]) === v;
}
const formOf = (ex: Exercise) => (ex.answer.value as { form: Record<string, unknown> }).form;

export const designEngine: CategoryEngine = {
  id: 'CS28',
  version: '1.0.0',
  subcategories: Object.keys(LEVEL),
  generate: (rng, opts) => draft(rng, opts.difficulty),
  verify(ex: Exercise) {
    const d = ex.data as DesignData;
    const f = formOf(ex);
    const checks: [string, () => boolean][] = [['levelMatchesKind', () => LEVEL[d.kind] === ex.difficulty]];
    if (d.sketches) {
      const sk = d.sketches;
      const shown = (f.right ?? f.options) as ChoiceOption[];
      checks.push(
        [
          'sketchesRendered',
          () => sk.every((s) => s.d in DOMAINS && SKETCH[s.t](DOMAINS[s.d]).join('\n') === s.code.join('\n')),
        ],
        ['sketchesShown', () => sk.every((s) => ex.question.latex.includes(codeTex(s.code)))],
        [
          'optionsDistinct',
          () =>
            new Set(shown.map((o) => o.text)).size === shown.length &&
            shown.every((o) => ex.question.latex.includes(o.tex)),
        ],
        [
          'ruleTable',
          () => {
            const want = sk.map((s) => RULE[conceptOf(s.t)]);
            const got = f.t === 'match' ? (f.map as number[]).map((k) => shown[k].text) : [shown[f.k as number].text];
            return want.length === got.length && want.every((w, i) => w === got[i]);
          },
        ],
        [
          'noOtherOptionFits',
          () =>
            sk.every((s) => {
              const fits = shown.filter(
                (o) => o.text === RULE[conceptOf(s.t)] || (ALSO[s.t] ?? []).some((a) => RULE[a] === o.text),
              );
              return fits.length === 1;
            }),
        ],
      );
    } else if (d.items) {
      const items = d.items;
      checks.push([
        'pairwiseOrder',
        () => {
          const fo = f as { items: ChoiceOption[]; order: number[] };
          const seq = fo.order.map((k) => fo.items[k].text);
          return (
            seq.length === items.length &&
            fo.items.every((o, i) => o.text === items[i]) &&
            seq.every((a, i) => seq.every((b, j) => i >= j || before(a, b)))
          );
        },
      ]);
    } else {
      const rels = d.rels!;
      const stmts = d.stmts!;
      checks.push(
        [
          'factsByMatrix',
          () => {
            const ks = stmts.flatMap((s, i) => (factsByMatrix(rels, s) ? [i] : []));
            return ks.length > 0 && ks.length < stmts.length && ks.join() === (f.ks as number[]).join();
          },
        ],
        ['statementsShown', () => (f.options as ChoiceOption[]).every((o, i) => o.text === stmtText(stmts[i]))],
      );
    }
    return runChecks('design-independent@1', checks);
  },
};
