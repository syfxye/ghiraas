import { useState, type ReactNode } from 'react';
import { HeartHandshake } from 'lucide-react';
import { Button, Dialog, DialogContent, DialogTrigger, Field, Select } from '@/components/ui';
import { Disclaimer, EvidenceDialog } from '@/components/islamic';
import { useContent } from '@/hooks/data';
import { recordActivity } from '@/lib/activity';
import { uid } from '@/lib/utils';
import { cn } from '@/lib/utils';

/** «أضف عملاً صالحاً» — log a deed, fast or nafl prayer the user performed. */
export function LogDeedDialog({ trigger, preselect }: { trigger?: ReactNode; preselect?: string }) {
  const { visibleItems, hadithMap } = useContent();
  const deeds = visibleItems.filter((i) => ['deed', 'fast'].includes(i.kind) || ['duha', 'witr', 'qiyam', 'walk_mosque'].includes(i.id));
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string>(preselect ?? '');
  const [when, setWhen] = useState<'now' | 'yesterday'>('now');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const item = deeds.find((d) => d.id === picked);
    if (!item || busy) return;
    setBusy(true);
    const at = new Date();
    if (when === 'yesterday') at.setDate(at.getDate() - 1);
    await recordActivity({ type: item.kind === 'fast' ? 'fast' : item.kind === 'prayer' ? 'prayer' : 'deed', itemId: item.id, count: 1, at, idempotencyKey: 'deed:' + uid() });
    setBusy(false);
    setDone(true);
    window.setTimeout(() => {
      setDone(false);
      setOpen(false);
      setPicked('');
    }, 1400);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <HeartHandshake size={16} /> أضف عملاً صالحاً
          </Button>
        )}
      </DialogTrigger>
      <DialogContent title="أضف عملاً صالحاً" description="سجّل عملاً أدّيته؛ يبقى السجل خاصاً بك.">
        {done ? (
          <p className="py-8 text-center font-display text-lg text-accent">سُجّل العمل — تقبّل الله منك.</p>
        ) : (
          <div className="space-y-4">
            <div className="grid max-h-[46dvh] grid-cols-2 gap-2 overflow-y-auto">
              {deeds.map((d) => (
                <button
                  key={d.id}
                  onClick={() => setPicked(d.id)}
                  className={cn('rounded-xl border p-3 text-right text-sm', picked === d.id ? 'border-accent bg-accent/10' : 'border-line hover:bg-surface-2')}
                >
                  <span className="font-semibold">{d.title}</span>
                </button>
              ))}
            </div>
            {picked && (
              <div className="rounded-xl bg-surface-2 p-3 text-sm text-ink-soft">
                {deeds.find((d) => d.id === picked)?.virtue}{' '}
                <EvidenceDialog item={deeds.find((d) => d.id === picked)!} hadiths={hadithMap} />
              </div>
            )}
            <Field label="متى؟">
              <Select value={when} onChange={(e) => setWhen(e.target.value as 'now' | 'yesterday')}>
                <option value="now">اليوم</option>
                <option value="yesterday">أمس</option>
              </Select>
            </Field>
            <Button variant="primary" className="w-full" disabled={!picked || busy} onClick={submit}>
              تسجيل العمل
            </Button>
            <Disclaimer compact />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
