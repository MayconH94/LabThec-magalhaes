import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { ClientCard, Owner, Priority, StageId } from '../types/crm';
import { PIPELINE_STAGES } from '../data/initialData';

interface NewClientModalProps {
  open: boolean;
  initialStageId: StageId;
  owners: Owner[];
  onClose: () => void;
  onCreate: (client: Omit<ClientCard, 'id' | 'createdAt' | 'notes'>) => void;
}

export const NewClientModal: React.FC<NewClientModalProps> = ({
  open,
  initialStageId,
  owners,
  onClose,
  onCreate,
}) => {
  const [company, setCompany] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactRole, setContactRole] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [segment, setSegment] = useState('Tecnologia');
  const [value, setValue] = useState('45000');
  const [stageId, setStageId] = useState<StageId>(initialStageId);
  const [priority, setPriority] = useState<Priority>('media');
  const [ownerId, setOwnerId] = useState(owners[0]?.id ?? 'owner-1');
  const [expectedClose, setExpectedClose] = useState('2027-01-20');
  const [nextStep, setNextStep] = useState('');

  useEffect(() => {
    if (open) {
      setStageId(initialStageId);
    }
  }, [open, initialStageId]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!company.trim() || !contactName.trim()) return;

    onCreate({
      company: company.trim(),
      contactName: contactName.trim(),
      contactRole: contactRole.trim() || 'Decisor',
      email: email.trim(),
      phone: phone.trim(),
      segment: segment.trim() || 'B2B',
      value: Math.max(0, Number(value) || 0),
      stageId,
      priority,
      ownerId,
      expectedClose,
      nextStep: nextStep.trim() || 'Agendar primeira reunião de alinhamento',
    });

    setCompany('');
    setContactName('');
    setContactRole('');
    setEmail('');
    setPhone('');
    setNextStep('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-client-title"
        className="relative z-10 flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-2xl border border-[#222226] bg-[#111113] shadow-2xl sm:rounded-xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#222226] px-4 py-3.5 sm:px-6 sm:py-4">
          <div>
            <h2 id="new-client-title" className="text-base font-semibold text-[#FAFAFA]">
              Novo cliente B2B
            </h2>
            <p className="text-xs text-[#71717A]">
              Cadastre uma nova oportunidade no funil comercial.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="rounded-md p-1.5 text-[#A1A1AA] hover:bg-[#18181B] hover:text-[#FAFAFA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-4 sm:p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#A1A1AA]">
                Nome da empresa *
              </label>
              <input
                type="text"
                required
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Ex.: Horizonte Transportes S.A."
                className="mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA]">
                Contato principal *
              </label>
              <input
                type="text"
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Ex.: Mariana Vasconcelos"
                className="mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA]">
                Cargo
              </label>
              <input
                type="text"
                value={contactRole}
                onChange={(e) => setContactRole(e.target.value)}
                placeholder="Ex.: Diretor Comercial"
                className="mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA]">
                Valor estimado (BRL)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="font-tabular mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA]">
                Etapa inicial
              </label>
              <select
                value={stageId}
                onChange={(e) => setStageId(e.target.value as StageId)}
                className="mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              >
                {PIPELINE_STAGES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA]">
                Segmento
              </label>
              <input
                type="text"
                value={segment}
                onChange={(e) => setSegment(e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA]">
                Prioridade
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              >
                <option value="alta">Alta</option>
                <option value="media">Média</option>
                <option value="baixa">Baixa</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA]">
                Responsável
              </label>
              <select
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              >
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA]">
                Previsão de fechamento
              </label>
              <input
                type="date"
                value={expectedClose}
                onChange={(e) => setExpectedClose(e.target.value)}
                className="font-tabular mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#A1A1AA]">
                Próximo passo
              </label>
              <input
                type="text"
                value={nextStep}
                onChange={(e) => setNextStep(e.target.value)}
                placeholder="Ex.: Agendar diagnóstico com diretoria"
                className="mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#222226] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[#27272A] bg-[#141417] px-4 py-2 text-xs font-medium text-[#A1A1AA] hover:text-[#FAFAFA]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-md bg-[#A3E635] px-4 py-2 text-xs font-semibold text-[#09090B] hover:bg-[#BEF264]"
            >
              Criar cliente
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
