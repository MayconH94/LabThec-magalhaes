import { OWNERS, PIPELINE_STAGES } from '../data/initialData';
import type { ClientCard, Owner, Priority, StageId } from '../types/crm';
import { addDaysISO, isValidISODate, todayISO } from './dates';
import { canonicalPhone } from './whatsapp';

type NewClient = Omit<ClientCard, 'id' | 'createdAt' | 'notes'>;
type Field = keyof NewClient;

const BOM = '\uFEFF';
const SEPARATOR = ';';
const EXAMPLE_COMPANY = 'Empresa Exemplo (apague esta linha)';

const HEADERS = [
  'Empresa',
  'Contato',
  'Cargo',
  'E-mail',
  'Telefone',
  'Segmento',
  'Valor',
  'Etapa',
  'Prioridade',
  'Responsável',
  'Previsão de fechamento',
  'Próximo passo',
  'Criado em',
];

const PRIORITY_LABELS: Record<Priority, string> = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };

/** Minúsculas, sem acento e sem pontuação (mesma regra de nome de empresa do servidor). */
function normalize(value: string): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`´]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const compact = (value: string) => normalize(value).replace(/ /g, '');

// --------------------------------------------------------------------- export

/** Célula que o Excel poderia executar como fórmula. */
const FORMULA = /^(?:\s*[=+\-@＝＋－＠]|[\t\r\n])/;

function quoteCell(value: string): string {
  return /[";,\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function textCell(value: string | undefined): string {
  const v = value ?? '';
  return quoteCell(FORMULA.test(v) ? `'${v}` : v);
}

function dateBR(iso: string): string {
  return isValidISODate(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '';
}

export function exportClientsCsv(clients: ClientCard[], owners: Owner[]): string {
  const ownerNames = new Map(owners.map((o) => [o.id, o.name]));
  const stageTitles = new Map(PIPELINE_STAGES.map((s) => [s.id, s.title]));
  const lines = [HEADERS.join(SEPARATOR)];

  for (const c of clients) {
    lines.push(
      [
        textCell(c.company),
        textCell(c.contactName),
        textCell(c.contactRole),
        textCell(c.email),
        textCell(c.phone),
        textCell(c.segment),
        Number.isFinite(c.value) ? c.value.toFixed(2).replace('.', ',') : '',
        textCell(stageTitles.get(c.stageId) ?? c.stageId),
        textCell(PRIORITY_LABELS[c.priority] ?? c.priority),
        textCell(ownerNames.get(c.ownerId) ?? c.ownerId),
        dateBR(c.expectedClose),
        textCell(c.nextStep),
        dateBR(c.createdAt),
      ].join(SEPARATOR)
    );
  }

  return `${BOM}${lines.join('\r\n')}\r\n`;
}

/** Modelo para preenchimento. A linha de exemplo é ignorada na importação. */
export function csvTemplate(): string {
  const headers = HEADERS.slice(0, -1); // "Criado em" é preenchido pelo sistema
  const example = [
    EXAMPLE_COMPANY,
    'Maria Silva',
    'Diretora',
    'maria@exemplo.com.br',
    '(11) 98888-7777',
    'Tecnologia',
    '1500,00',
    'Prospecção',
    'Média',
    OWNERS[0]?.name ?? '',
    '31/01/2027',
    'Fazer o primeiro contato',
  ];
  return `${BOM}${headers.join(SEPARATOR)}\r\n${example.map(quoteCell).join(SEPARATOR)}\r\n`;
}

// --------------------------------------------------------------------- import

const HEADER_ALIASES: Record<Field, string[]> = {
  company: ['empresa', 'company', 'nomedaempresa', 'nomefantasia', 'razaosocial', 'cliente', 'conta'],
  contactName: ['contato', 'contact', 'contactname', 'nomedocontato'],
  contactRole: ['cargo', 'funcao', 'role', 'contactrole', 'cargodocontato'],
  email: ['email', 'mail', 'emaildocontato'],
  phone: ['telefone', 'phone', 'celular', 'whatsapp', 'fone', 'tel', 'telefonewhatsapp'],
  segment: ['segmento', 'segment', 'setor', 'ramo', 'categoria'],
  value: ['valor', 'value', 'valorr', 'valorestimado', 'valordonegocio'],
  stageId: ['etapa', 'stage', 'stageid', 'fase', 'estagio'],
  priority: ['prioridade', 'priority'],
  ownerId: ['responsavel', 'owner', 'ownerid', 'vendedor'],
  expectedClose: [
    'previsaodefechamento',
    'previsao',
    'fechamentoprevisto',
    'datadefechamento',
    'expectedclose',
  ],
  nextStep: ['proximopasso', 'proximaacao', 'nextstep'],
};

const STAGE_ALIASES: Record<string, StageId> = {
  prospeccao: 'prospeccao',
  prospecto: 'prospeccao',
  lead: 'prospeccao',
  novo: 'prospeccao',
  qualificacao: 'qualificacao',
  qualificado: 'qualificacao',
  proposta: 'proposta',
  propostaenviada: 'proposta',
  negociacao: 'negociacao',
  fechado: 'fechado',
  fechadoganho: 'fechado',
  ganho: 'fechado',
};

const PRIORITY_ALIASES: Record<string, Priority> = {
  alta: 'alta',
  high: 'alta',
  media: 'media',
  medium: 'media',
  baixa: 'baixa',
  low: 'baixa',
};

interface CsvRecord {
  line: number;
  cells: string[];
  unterminated: boolean;
}

function detectDelimiter(text: string, start: number): string {
  let semicolons = 0;
  let commas = 0;
  let quoted = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (ch === ';') semicolons++;
    else if (ch === ',') commas++;
    else if ((ch === '\n' || ch === '\r') && semicolons + commas > 0) break;
  }
  return commas > semicolons ? ',' : ';';
}

/** Leitor CSV (RFC 4180): aspas, separador e quebra de linha dentro do campo. */
function readRecords(text: string): CsvRecord[] {
  let start = text.startsWith(BOM) ? 1 : 0;
  let line = 1;
  let delimiter = '';

  const sep = /^sep=(.)(\r\n|\n|\r)/i.exec(text.slice(start, start + 8));
  if (sep) {
    delimiter = sep[1];
    start += sep[0].length;
    line++;
  }
  delimiter ||= detectDelimiter(text, start);

  const records: CsvRecord[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let recordLine = line;

  const endRecord = (unterminated: boolean) => {
    cells.push(cell);
    if (unterminated || cells.some((c) => c.trim() !== '')) {
      records.push({ line: recordLine, cells, unterminated });
    }
    cells = [];
    cell = '';
  };

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\r' && text[i + 1] === '\n') continue;
    const newline = ch === '\n' || ch === '\r';
    if (newline) line++;

    if (quoted) {
      if (ch !== '"') cell += newline ? '\n' : ch;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && cell.trim() === '') {
      quoted = true;
      cell = '';
    } else if (ch === delimiter) {
      cells.push(cell);
      cell = '';
    } else if (newline) {
      endRecord(false);
      recordLine = line;
    } else {
      cell += ch;
    }
  }
  if (quoted || cell !== '' || cells.length > 0) endRecord(quoted);

  return records;
}

/** "R$ 1.500,00", "1500", "1.500", "1500.50" ou "1,500.00". `null` se não for um valor válido. */
function parseMoney(raw: string): number | null {
  let s = raw.replace(/r\$/i, '').replace(/\s/g, '');
  if (!/^\d[\d.,]*$/.test(s)) return null;

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  let decimal = '';
  if (lastComma >= 0 && lastDot >= 0) decimal = lastComma > lastDot ? ',' : '.';
  else if (lastComma >= 0 && s.indexOf(',') === lastComma) decimal = ',';
  // ponto único: "1.500" é milhar (BR); "1500.5" é decimal
  else if (lastDot >= 0 && s.indexOf('.') === lastDot && !/^[1-9]\d{0,2}\.\d{3}$/.test(s)) {
    decimal = '.';
  }

  let fraction = '';
  if (decimal) {
    const at = s.lastIndexOf(decimal);
    fraction = s.slice(at + 1);
    s = s.slice(0, at);
    if (!/^\d*$/.test(fraction)) return null;
  }
  if (!/^\d+$/.test(s) && !/^\d{1,3}(?:(\.|,)\d{3})(?:\1\d{3})*$/.test(s)) return null;

  const value = Number(`${s.replace(/[.,]/g, '')}.${fraction || '0'}`);
  return Number.isFinite(value) ? value : null;
}

/** DD/MM/AAAA, DD/MM/AA ou AAAA-MM-DD. */
function parseDate(raw: string): string | null {
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(raw);
  const iso = br
    ? `${br[3].length === 2 ? `20${br[3]}` : br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}`
    : raw;
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && isValidISODate(iso) ? iso : null;
}

/** Desfaz a proteção contra fórmula aplicada na exportação. */
function cleanCell(value: string): string {
  const v = value.trim();
  return v.startsWith("'") && FORMULA.test(v.slice(1)) ? v.slice(1).trim() : v;
}

function mapHeader(cells: string[]): Map<Field, number[]> {
  const names = cells.map(compact);
  const columns = new Map<Field, number[]>();
  for (const field of Object.keys(HEADER_ALIASES) as Field[]) {
    // a ordem dos apelidos define a preferência quando há mais de uma coluna
    const found = HEADER_ALIASES[field].flatMap((alias) =>
      names.flatMap((name, i) => (name === alias ? [i] : []))
    );
    if (found.length) columns.set(field, found);
  }

  // "Nome" é o contato quando há coluna de empresa; senão, é a própria empresa
  const nome = names.indexOf('nome');
  if (nome >= 0) {
    const field: Field = columns.has('company') ? 'contactName' : 'company';
    columns.set(field, [...(columns.get(field) ?? []), nome]);
  }
  return columns;
}

export function parseClientsCsv(
  text: string,
  existing: ClientCard[],
  defaultOwnerId: string
): {
  toCreate: NewClient[];
  duplicates: { line: number; company: string; reason: string }[];
  errors: { line: number; message: string }[];
} {
  const toCreate: NewClient[] = [];
  const duplicates: { line: number; company: string; reason: string }[] = [];
  const errors: { line: number; message: string }[] = [];
  const result = { toCreate, duplicates, errors };

  if (text.includes('\uFFFD')) {
    errors.push({
      line: 1,
      message: 'O arquivo não está em UTF-8. No Excel, salve como "CSV UTF-8" e importe de novo.',
    });
    return result;
  }

  const [header, ...rows] = readRecords(text);
  if (!header) {
    errors.push({ line: 1, message: 'Arquivo vazio.' });
    return result;
  }
  const columns = mapHeader(header.cells);
  if (!columns.has('company')) {
    errors.push({ line: header.line, message: 'Coluna "Empresa" não encontrada no cabeçalho.' });
    return result;
  }
  if (header.unterminated) {
    errors.push({ line: header.line, message: 'Aspas abertas sem fechar no cabeçalho.' });
    return result;
  }

  const owners = new Map<string, string>();
  for (const o of OWNERS) {
    for (const key of [o.id, o.name, o.shortName, o.email]) owners.set(compact(key), o.id);
  }

  // chave -> onde já apareceu
  const phones = new Map<string, string>();
  const names = new Map<string, string>();
  const register = (company: string, phone: string, where: string) => {
    const name = normalize(company);
    const digits = canonicalPhone(phone);
    if (name && !names.has(name)) names.set(name, where);
    if (digits.length >= 8 && !phones.has(digits)) phones.set(digits, where);
  };
  for (const c of existing) register(c.company, c.phone, 'no CRM');

  const defaultClose = addDaysISO(todayISO(), 30);

  for (const { line, cells, unterminated } of rows) {
    if (unterminated) {
      errors.push({
        line,
        message: 'Aspas abertas sem fechar: esta linha e as seguintes não foram lidas.',
      });
      continue;
    }

    const get = (field: Field): string => {
      for (const i of columns.get(field) ?? []) {
        const value = cleanCell(cells[i] ?? '');
        if (value) return value;
      }
      return '';
    };

    const company = get('company');
    if (!company) {
      errors.push({ line, message: 'Empresa é obrigatória.' });
      continue;
    }
    if (company === EXAMPLE_COMPANY) continue;

    const problems: string[] = [];

    const rawValue = get('value');
    const value = rawValue ? parseMoney(rawValue) : 0;
    if (value === null) problems.push(`Valor inválido: "${rawValue}".`);

    const rawStage = get('stageId');
    const stageId = rawStage ? STAGE_ALIASES[compact(rawStage)] : 'prospeccao';
    if (!stageId) problems.push(`Etapa desconhecida: "${rawStage}".`);

    const rawPriority = get('priority');
    const priority = rawPriority ? PRIORITY_ALIASES[compact(rawPriority)] : 'media';
    if (!priority) problems.push(`Prioridade desconhecida: "${rawPriority}".`);

    const rawDate = get('expectedClose');
    const expectedClose = rawDate ? parseDate(rawDate) : defaultClose;
    if (!expectedClose) problems.push(`Data inválida: "${rawDate}" (use DD/MM/AAAA).`);

    const phone = get('phone');
    if (/^\d+([.,]\d+)?e\+?\d+$/i.test(phone)) {
      problems.push('Telefone em notação científica: formate a coluna como Texto no Excel.');
    }

    if (problems.length || value === null || !stageId || !priority || !expectedClose) {
      errors.push({ line, message: problems.join(' ') });
      continue;
    }

    const digits = canonicalPhone(phone);
    const samePhone = digits.length >= 8 ? phones.get(digits) : undefined;
    const sameName = names.get(normalize(company));
    if (samePhone || sameName) {
      duplicates.push({
        line,
        company,
        reason: samePhone ? `Telefone já existe ${samePhone}.` : `Empresa já existe ${sameName}.`,
      });
      continue;
    }
    register(company, phone, `na linha ${line} do arquivo`);

    toCreate.push({
      company,
      contactName: get('contactName') || 'A definir',
      contactRole: get('contactRole') || 'Decisor',
      email: get('email'),
      phone,
      segment: get('segment') || 'B2B',
      value,
      stageId,
      priority,
      ownerId: owners.get(compact(get('ownerId'))) ?? defaultOwnerId,
      expectedClose,
      nextStep: get('nextStep') || 'Realizar contato inicial',
    });
  }

  return result;
}
