import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react';
import type { ClientCard, StageId } from '../types/crm';
import {
  PIPELINE_STAGES,
  formatBRL,
  formatDateBR,
  getOwnerById,
  getPriorityLabel,
} from '../data/initialData';
import { Avatar } from './Avatar';

interface ClientsTableViewProps {
  clients: ClientCard[];
  onSelectClient: (client: ClientCard) => void;
  onChangeStage: (clientId: string, stageId: StageId) => void;
}

type SortField = 'company' | 'value' | 'stageId' | 'priority' | 'expectedClose';
type SortDir = 'asc' | 'desc';

const STAGE_ORDER: Record<StageId, number> = {
  prospeccao: 1,
  qualificacao: 2,
  proposta: 3,
  negociacao: 4,
  fechado: 5,
};

const PRIORITY_ORDER = { alta: 3, media: 2, baixa: 1 };

export const ClientsTableView: React.FC<ClientsTableViewProps> = ({
  clients,
  onSelectClient,
  onChangeStage,
}) => {
  const [query, setQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('value');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'company' ? 'asc' : 'desc');
    }
  };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? clients.filter((c) =>
          `${c.company} ${c.contactName} ${c.segment} ${c.email}`
            .toLowerCase()
            .includes(q)
        )
      : clients;

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'company':
          cmp = a.company.localeCompare(b.company, 'pt-BR');
          break;
        case 'value':
          cmp = a.value - b.value;
          break;
        case 'stageId':
          cmp = STAGE_ORDER[a.stageId] - STAGE_ORDER[b.stageId];
          break;
        case 'priority':
          cmp = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
          break;
        case 'expectedClose':
          cmp = a.expectedClose.localeCompare(b.expectedClose);
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [clients, query, sortField, sortDir]);

  const totalFilteredValue = rows.reduce((sum, c) => sum + c.value, 0);

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-[#94A3B8]" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-[#2563EB]" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-[#2563EB]" />
    );
  };

  return (
    <div className="flex h-full flex-col overflow-hidden px-6 py-5">
      {/* Toolbar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar por empresa, contato, setor ou e-mail..."
            className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white pl-8 pr-3 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
          />
        </div>

        <div className="flex items-center gap-4 text-xs text-[#64748B]">
          <span>
            <strong className="font-tabular font-semibold text-[#0F172A]">
              {rows.length}
            </strong>{' '}
            contas
          </span>
          <span className="text-[#CBD5E1]">|</span>
          <span>
            Total:{' '}
            <strong className="font-tabular font-semibold text-[#0F172A]">
              {formatBRL(totalFilteredValue)}
            </strong>
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto rounded-lg border border-[#E2E8F0] bg-white">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead className="sticky top-0 z-10 border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            <tr>
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('company')}
                  className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                >
                  Empresa / Contato
                  {renderSortIcon('company')}
                </button>
              </th>
              <th className="px-4 py-3">Setor</th>
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('stageId')}
                  className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                >
                  Etapa
                  {renderSortIcon('stageId')}
                </button>
              </th>
              <th className="px-4 py-3 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('value')}
                  className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                >
                  Valor
                  {renderSortIcon('value')}
                </button>
              </th>
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('priority')}
                  className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                >
                  Prioridade
                  {renderSortIcon('priority')}
                </button>
              </th>
              <th className="px-4 py-3">Responsável</th>
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('expectedClose')}
                  className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                >
                  Previsão
                  {renderSortIcon('expectedClose')}
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {rows.map((client) => {
              const owner = getOwnerById(client.ownerId);
              return (
                <tr
                  key={client.id}
                  onClick={() => onSelectClient(client)}
                  className="cursor-pointer transition-colors hover:bg-[#F8FAFC]"
                >
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#0F172A]">{client.company}</div>
                    <div className="text-xs text-[#64748B]">
                      {client.contactName}
                      {client.contactRole ? ` · ${client.contactRole}` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#475569]">{client.segment}</td>
                  <td
                    className="px-4 py-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <select
                      value={client.stageId}
                      onChange={(e) =>
                        onChangeStage(client.id, e.target.value as StageId)
                      }
                      aria-label={`Etapa de ${client.company}`}
                      className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#334155] focus:border-[#2563EB] focus:outline-none"
                    >
                      {PIPELINE_STAGES.map((stage) => (
                        <option key={stage.id} value={stage.id}>
                          {stage.title}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="font-tabular px-4 py-3 text-right font-semibold text-[#0F172A]">
                    {formatBRL(client.value)}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <span
                      className={
                        client.priority === 'alta'
                          ? 'font-semibold text-[#0F172A]'
                          : 'text-[#64748B]'
                      }
                    >
                      {getPriorityLabel(client.priority)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Avatar
                        name={owner.name}
                        initials={owner.initials}
                        size="xs"
                      />
                      <span className="text-xs text-[#334155]">{owner.shortName}</span>
                    </div>
                  </td>
                  <td className="font-tabular px-4 py-3 text-xs text-[#64748B]">
                    {formatDateBR(client.expectedClose)}
                  </td>
                </tr>
              );
            })}

            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-12 text-center text-sm text-[#94A3B8]"
                >
                  Nenhum cliente encontrado para o filtro aplicado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
