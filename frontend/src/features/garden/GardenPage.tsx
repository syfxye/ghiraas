import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Box, Gem, Home, Layers, Move3d, Palmtree, Sparkles, TreeDeciduous, Landmark } from 'lucide-react';
import { useContent } from '@/hooks/data';
import { useSettings } from '@/store/settings';
import { Button, Card, Dialog, DialogContent, Switch } from '@/components/ui';
import { Disclaimer, HadithCard } from '@/components/islamic';
import { GardenView, useGardenModel, usePick } from './GardenView';
import { shortDate } from '@/lib/time';
import { fmt, cn } from '@/lib/utils';
import type { SymbolKind } from '@/lib/garden';

export const SYMBOLS: Record<SymbolKind, { label: string; icon: typeof TreeDeciduous; desc: string; link: string }> = {
  tree: { label: 'غراس', icon: TreeDeciduous, desc: 'كل غرسة تمثل كلمة مسجّلة من: سبحان الله، الحمد لله، لا إله إلا الله، الله أكبر.', link: '/tasbih?item=subhanallah' },
  palm: { label: 'نخيل', icon: Palmtree, desc: 'كل نخلة تمثل «سبحان الله العظيم وبحمده» مسجّلة.', link: '/tasbih?item=subhan_azim_wabihamdih' },
  house: { label: 'بيوت', icon: Home, desc: 'كل بيت يمثل مجموعة مكتملة من عشر قراءات لسورة الإخلاص في يوم واحد (الحديث مختلف في ثبوته).', link: '/tasbih?item=ikhlas&target=10' },
  pavilion: { label: 'أروقة', icon: Landmark, desc: 'كل رواق يمثل يوماً أكملت فيه السنن الرواتب الاثنتي عشرة ركعة (صحيح مسلم 728).', link: '/' },
  gem: { label: 'جواهر', icon: Gem, desc: 'كل جوهرة تمثل تسجيل «لا حول ولا قوة إلا بالله» — وهي «كنز من كنوز الجنة».', link: '/tasbih?item=hawqala' },
};

export default function GardenPage() {
  const model = useGardenModel();
  const { hadithMap } = useContent();
  const settings = useSettings();
  const [mode, setMode] = useState<'2d' | '3d'>(settings.scene === '2d' ? '2d' : '3d');
  const { pick, setPick, date } = usePick(model);

  if (!model) return null;
  const empty = Object.values(model.layers).every((l) => l.count === 0);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-gold-ink">حديقة رمزية للإنجاز والتذكير</p>
          <h1 className="font-display text-3xl font-bold">غِراسي</h1>
          <p className="mt-1 max-w-xl text-sm text-ink-soft">كل عنصر هنا مرتبط بعمل سجّلته وبالنص الذي ورد فيه. هي رموز للتذكير، وليست تصويراً للجنة ولا لنعيمها.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-line bg-surface-2 p-1">
            {(['3d', '2d'] as const).map((m) => (
              <button key={m} onClick={() => setMode(m)} className={cn('flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm', mode === m ? 'bg-accent text-accent-ink' : 'text-ink-soft')}>
                {m === '3d' ? <Box size={15} /> : <Layers size={15} />}
                {m === '3d' ? 'ثلاثي الأبعاد' : 'ثنائي الأبعاد'}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 rounded-xl border border-line px-3 py-1.5 text-sm text-ink-soft">
            المؤثرات
            <Switch checked={settings.effects === 'full'} onCheckedChange={(v) => settings.set({ effects: v ? 'full' : 'reduced' })} label="المؤثرات" />
          </label>
        </div>
      </header>

      <div className="relative h-[62dvh] min-h-[380px] overflow-hidden rounded-3xl border border-line shadow-2xl">
        <GardenView model={model} mode={mode} interactive onPick={setPick} />
        {empty && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-gradient-to-t from-bg/70 to-transparent">
            <div className="pointer-events-auto glass max-w-sm rounded-2xl p-5 text-center">
              <Sparkles className="mx-auto mb-2 text-gold-ink" />
              <p className="font-display font-bold">حديقتك تنتظر أول غرسة</p>
              <p className="mt-1 text-sm text-ink-soft">سجّل «سبحان الله» أو «الحمد لله» لتظهر بذرتك الأولى.</p>
              <Link to="/tasbih?item=subhanallah">
                <Button variant="primary" className="mt-3">
                  ابدأ التسبيح
                </Button>
              </Link>
            </div>
          </div>
        )}
        {mode === '3d' && (
          <p className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-midnight/60 px-3 py-1 text-[11px] text-ivory backdrop-blur">
            <Move3d size={13} /> اسحب للتدوير • عجلة/قرص للتكبير • W A S D للتجوّل • انقر عنصراً لتفاصيله
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {(Object.keys(SYMBOLS) as SymbolKind[]).map((k) => {
          const S = SYMBOLS[k];
          return (
            <Card key={k} className="p-4">
              <div className="flex items-center justify-between">
                <S.icon className="text-gold-ink" size={20} />
                <span className="font-display text-2xl font-bold tabular-nums">{fmt(model.layers[k].count)}</span>
              </div>
              <p className="mt-1 font-semibold">{S.label}</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-faint">{S.desc}</p>
              <Link to={S.link} className="mt-2 inline-block text-xs text-accent hover:underline">
                سجّل الآن
              </Link>
            </Card>
          );
        })}
      </div>

      <Card>
        <p className="mb-2 text-sm text-ink-soft">
          قطرات المطر وتموجات الماء تظهر عند تسجيل الاستغفار، والأنوار الهادئة عند تسجيل قراءة القرآن — وهي مؤثرات فنية فقط، لا تعني محو ذنب بعينه ولا قبول عمل.
        </p>
        <Disclaimer />
      </Card>

      <Dialog open={!!pick} onOpenChange={(o) => !o && setPick(null)}>
        {pick && (
          <DialogContent title={SYMBOLS[pick.kind].label} description={SYMBOLS[pick.kind].desc}>
            <div className="space-y-3">
              <p className="text-sm">
                تاريخ تسجيل العمل المرتبط: <b>{date ? shortDate(date) + ' — ' + date : '—'}</b>
              </p>
              {pick.perSymbol > 1 && <p className="text-xs text-ink-faint">لكثرة العناصر، يمثل كل رمز مرسوم {fmt(pick.perSymbol)} سجلات للحفاظ على أداء الجهاز.</p>}
              {model.layers[pick.kind].hadithIds.map((id) => {
                const h = hadithMap.get(id);
                return h ? <HadithCard key={id} hadith={h} compact /> : null;
              })}
              <Disclaimer compact />
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
