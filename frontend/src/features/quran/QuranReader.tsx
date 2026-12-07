import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, ArrowRight, Bookmark, BookOpenCheck, Heart, Minus, MoonStar, Pause, Play, Plus, ScrollText, X } from 'lucide-react';
import { db } from '@/lib/db';
import { useQuran, HadithCard, Disclaimer } from '@/components/islamic';
import { useContent, useLogs, useToday } from '@/hooks/data';
import { useSettings } from '@/store/settings';
import { globalIndex, loadTafsir, rangeStats, arabicAyahNumber } from '@/lib/quran';
import { recordQuranReading } from '@/lib/activity';
import { Badge, Button, Card, Dialog, DialogContent, Select } from '@/components/ui';
import { cn, fmt, uid } from '@/lib/utils';

const AUDIO = (gi: number) => `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${gi + 1}.mp3`;

export default function QuranReader() {
  const { surah: sp = '1' } = useParams();
  const surah = Math.min(114, Math.max(1, Number(sp) || 1));
  const [params] = useSearchParams();
  const planId = params.get('plan') ?? undefined;
  const location = useLocation();
  const nav = useNavigate();
  const q = useQuran();
  const { hadithMap } = useContent();
  const { today } = useToday();
  const todayLogs = useLogs(today);
  const settings = useSettings();
  const plans = useLiveQuery(() => db.khatmah.toArray(), []);
  const marks = useLiveQuery(() => db.bookmarks.where('[surah+ayah]').between([surah, 0], [surah, 9999]).toArray(), [surah]);
  const [night, setNight] = useState(false);
  const [showTafsir, setShowTafsir] = useState(false);
  const [tafsir, setTafsir] = useState<string[] | null>(null);
  const [from, setFrom] = useState<number | null>(null);
  const [to, setTo] = useState<number | null>(null);
  const [menu, setMenu] = useState<number | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [plan, setPlan] = useState<string>(planId ?? '');
  const [nonce, setNonce] = useState(uid());
  const [saved, setSaved] = useState<string | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const [audioErr, setAudioErr] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const scale = settings.quranFontScale;

  useEffect(() => setPlan(planId ?? ''), [planId]);
  useEffect(() => {
    if (showTafsir && !tafsir) void loadTafsir().then(setTafsir);
  }, [showTafsir, tafsir]);

  // reset selection when the surah changes
  useEffect(() => {
    setFrom(null);
    setTo(null);
    setMenu(null);
    stop();
  }, [surah]); // eslint-disable-line react-hooks/exhaustive-deps

  // scroll to #aN
  useEffect(() => {
    if (!q) return;
    const m = location.hash.match(/^#a(\d+)$/);
    const el = m ? document.getElementById(`a${m[1]}`) : null;
    if (el) window.setTimeout(() => el.scrollIntoView({ block: 'center' }), 60);
    else window.scrollTo({ top: 0 });
  }, [q, surah, location.hash]);

  // remember last reading position (the top-most visible ayah)
  useEffect(() => {
    if (!q) return;
    let t = 0;
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).map((e) => Number((e.target as HTMLElement).dataset.ayah));
        if (!vis.length) return;
        window.clearTimeout(t);
        const ayah = Math.min(...vis);
        t = window.setTimeout(() => void db.meta.put({ key: 'quran:last', value: { surah, ayah, at: new Date().toISOString() } }), 600);
      },
      { rootMargin: '-30% 0px -50% 0px' },
    );
    document.querySelectorAll('[data-ayah]').forEach((el) => io.observe(el));
    return () => {
      io.disconnect();
      window.clearTimeout(t);
    };
  }, [q, surah, showTafsir]);

  const stop = () => {
    audio.current?.pause();
    setPlaying(null);
  };
  const play = (ayah: number) => {
    if (!q) return;
    setAudioErr(false);
    const a = audio.current ?? (audio.current = new Audio());
    a.src = AUDIO(globalIndex(q, surah, ayah));
    a.onended = () => {
      const next = ayah + 1;
      if (next <= q.surahs[surah - 1].ayahs) {
        play(next);
        document.getElementById(`a${next}`)?.scrollIntoView({ block: 'center', behavior: settings.effects === 'off' ? 'auto' : 'smooth' });
      } else setPlaying(null);
    };
    a.onerror = () => {
      setAudioErr(true);
      setPlaying(null);
    };
    void a.play().catch(() => setAudioErr(true));
    setPlaying(ayah);
  };
  useEffect(() => () => audio.current?.pause(), []);

  const range = useMemo(() => {
    if (!q || from == null) return null;
    const a = Math.min(from, to ?? from);
    const b = Math.max(from, to ?? from);
    return { a, b, ...rangeStats(q, surah, a, b) };
  }, [q, from, to, surah]);

  const alreadyToday = useMemo(() => {
    if (!range || !todayLogs) return false;
    return todayLogs.some((l) => l.type === 'quran' && Number(l.meta?.surah) === surah && Number(l.meta?.fromAyah) <= range.a && Number(l.meta?.toAyah) >= range.b);
  }, [range, todayLogs, surah]);

  if (!q) return <div className="h-60 animate-pulse rounded-2xl bg-surface-2" />;
  const s = q.surahs[surah - 1];
  const ayahs = q.text[surah - 1];
  const markOf = (a: number, kind: 'bookmark' | 'favorite') => marks?.find((m) => m.ayah === a && m.kind === kind);
  const toggleMark = async (a: number, kind: 'bookmark' | 'favorite') => {
    const m = markOf(a, kind);
    if (m) await db.bookmarks.delete(m.id);
    else await db.bookmarks.add({ id: uid(), surah, ayah: a, kind, createdAt: new Date().toISOString() });
  };
  const pick = (a: number) => {
    if (from == null || to != null) {
      setFrom(a);
      setTo(null);
    } else setTo(a);
    setMenu(null);
  };

  const save = async () => {
    if (!range) return;
    await recordQuranReading(
      { surah, fromAyah: range.a, toAyah: range.b, ayahs: range.ayahs, letters: range.letters, pages: range.pages, planId: plan || undefined },
      `quran:${nonce}`,
    );
    setSaved(`سُجّلت قراءة ${fmt(range.ayahs)} آية من سورة ${s.name}.`);
    setConfirmOpen(false);
    setFrom(null);
    setTo(null);
    setNonce(uid());
  };

  const letterHadith = hadithMap.get('h_quran_letter');

  return (
    <div className={cn('mx-auto max-w-3xl', night && 'rounded-3xl bg-[#11160f] p-3 text-[#e8dcc0] sm:p-6')}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link to="/quran" className="inline-flex items-center gap-1 text-sm text-ink-soft hover:text-ink">
          <ArrowRight size={16} /> الفهرس
        </Link>
        <div className="ms-auto flex flex-wrap items-center gap-1">
          <Button size="icon" variant="ghost" onClick={() => settings.set({ quranFontScale: Math.max(0.8, +(scale - 0.1).toFixed(2)) })} aria-label="تصغير الخط">
            <Minus size={16} />
          </Button>
          <span className="w-10 text-center text-xs tabular-nums">{Math.round(scale * 100)}٪</span>
          <Button size="icon" variant="ghost" onClick={() => settings.set({ quranFontScale: Math.min(2.2, +(scale + 0.1).toFixed(2)) })} aria-label="تكبير الخط">
            <Plus size={16} />
          </Button>
          <Button size="sm" variant={showTafsir ? 'primary' : 'ghost'} onClick={() => setShowTafsir((v) => !v)} aria-pressed={showTafsir}>
            <ScrollText size={15} /> التفسير
          </Button>
          <Button size="sm" variant={night ? 'primary' : 'ghost'} onClick={() => setNight((v) => !v)} aria-pressed={night}>
            <MoonStar size={15} /> القراءة الليلية
          </Button>
          <Button size="sm" variant="ghost" onClick={() => (playing ? stop() : play(from ?? 1))}>
            {playing ? <Pause size={15} /> : <Play size={15} />} {playing ? 'إيقاف' : 'استماع'}
          </Button>
        </div>
      </div>
      {audioErr && <p className="mb-3 text-xs text-amber-600">تعذّر تحميل التلاوة — تحتاج التلاوة إلى اتصال بالإنترنت.</p>}

      <header className="mb-6 text-center">
        <div className="mx-auto inline-block rounded-2xl border border-gold/40 px-8 py-3">
          <h1 className="font-quran text-3xl">سورة {s.name}</h1>
          <p className="mt-1 text-xs opacity-70">
            {s.type} · {fmt(s.ayahs)} آية · الجزء {fmt(q.juz[q.offset[surah - 1]])} · الصفحة {fmt(q.page[q.offset[surah - 1]])}
          </p>
        </div>
        {q.hasBasmala[surah - 1] && surah !== 1 && <p className="quran-text mt-5 text-[1.6rem]">{q.basmala}</p>}
      </header>

      <p className="mb-3 text-center text-xs opacity-70">اضغط رقم الآية لتحديد بداية ما قرأت ثم نهايته، أو لإضافة علامة.</p>

      <div className={cn('quran-text text-justify', showTafsir ? 'space-y-4' : '')} style={{ fontSize: `${1.65 * scale}rem` }}>
        {ayahs.map((t, i) => {
          const a = i + 1;
          const inRange = range && a >= range.a && a <= range.b;
          return (
            <span key={a} id={`a${a}`} data-ayah={a} className={cn(showTafsir && 'block', 'scroll-mt-28')}>
              <span className={cn('rounded-md transition-colors', inRange && 'bg-accent/15', playing === a && 'bg-gold/25')}>{t}</span>{' '}
              <button
                onClick={() => setMenu(menu === a ? null : a)}
                className={cn('ayah-num cursor-pointer align-middle', (markOf(a, 'bookmark') || markOf(a, 'favorite')) && 'text-gold-ink underline')}
                aria-label={`خيارات الآية ${a}`}
              >
                {arabicAyahNumber(a)}
              </button>{' '}
              {menu === a && (
                <span className="glass mx-1 inline-flex flex-wrap items-center gap-1 rounded-xl p-1 align-middle font-sans text-sm" style={{ fontSize: '0.85rem' }}>
                  <Button size="sm" variant="soft" onClick={() => pick(a)}>
                    {from == null || to != null ? 'بداية القراءة' : 'نهاية القراءة'}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void toggleMark(a, 'bookmark')} aria-label="علامة">
                    <Bookmark size={14} className={markOf(a, 'bookmark') ? 'fill-current text-gold-ink' : ''} />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void toggleMark(a, 'favorite')} aria-label="مفضلة">
                    <Heart size={14} className={markOf(a, 'favorite') ? 'fill-current text-red-500' : ''} />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => (playing === a ? stop() : play(a))} aria-label="استماع">
                    {playing === a ? <Pause size={14} /> : <Play size={14} />}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setMenu(null)} aria-label="إغلاق">
                    <X size={14} />
                  </Button>
                </span>
              )}
              {showTafsir && tafsir && (
                <span className="mt-1 block rounded-xl bg-surface-2/60 p-3 font-sans text-sm leading-relaxed opacity-90" style={{ fontSize: '0.92rem' }}>
                  {tafsir[globalIndex(q, surah, a)]}
                </span>
              )}
            </span>
          );
        })}
      </div>
      {showTafsir && <p className="mt-3 text-xs opacity-60">التفسير: التفسير الميسر — مجمع الملك فهد لطباعة المصحف الشريف.</p>}

      <div className="mt-8 flex items-center justify-between">
        {surah > 1 ? (
          <Button variant="ghost" onClick={() => nav(`/quran/${surah - 1}${planId ? `?plan=${planId}` : ''}`)}>
            <ArrowRight size={16} /> {q.surahs[surah - 2].name}
          </Button>
        ) : (
          <span />
        )}
        <Button
          variant="primary"
          onClick={() => {
            setFrom(1);
            setTo(s.ayahs);
            setConfirmOpen(true);
          }}
        >
          <BookOpenCheck size={16} /> قرأت السورة كاملة
        </Button>
        {surah < 114 ? (
          <Button variant="ghost" onClick={() => nav(`/quran/${surah + 1}${planId ? `?plan=${planId}` : ''}`)}>
            {q.surahs[surah].name} <ArrowLeft size={16} />
          </Button>
        ) : (
          <span />
        )}
      </div>

      {saved && (
        <Card className="mt-4 border-accent/40 text-sm">
          {saved}{' '}
          <button className="text-accent underline" onClick={() => setSaved(null)}>
            حسناً
          </button>
        </Card>
      )}

      {range && !confirmOpen && (
        <div className="glass fixed inset-x-3 bottom-20 z-30 mx-auto flex max-w-xl items-center gap-3 rounded-2xl p-3 font-sans text-ink shadow-xl lg:bottom-6">
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-bold">
              الآيات {fmt(range.a)}–{fmt(range.b)} · {fmt(range.ayahs)} آية
            </p>
            <p className="text-xs text-ink-soft">{to == null ? 'اختر آية النهاية، أو سجّل هذه الآية وحدها' : `${fmt(range.pages.length)} صفحة`}</p>
          </div>
          <Button variant="primary" onClick={() => setConfirmOpen(true)}>
            سجّل القراءة
          </Button>
          <Button size="icon" variant="ghost" onClick={() => (setFrom(null), setTo(null))} aria-label="إلغاء التحديد">
            <X size={16} />
          </Button>
        </div>
      )}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent title="تأكيد القراءة" description="لا تُسجَّل القراءة إلا بتأكيدك أنك قرأت هذه الآيات.">
          {range && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-surface-2 p-3">
                  <p className="text-xs text-ink-faint">الآيات</p>
                  <p className="font-display text-xl font-bold">{fmt(range.ayahs)}</p>
                </div>
                <div className="rounded-xl bg-surface-2 p-3">
                  <p className="text-xs text-ink-faint">الصفحات</p>
                  <p className="font-display text-xl font-bold">{fmt(range.pages.length)}</p>
                </div>
                <div className="rounded-xl bg-surface-2 p-3">
                  <p className="text-xs text-ink-faint">الحروف (تقديري)</p>
                  <p className="font-display text-xl font-bold">{fmt(range.letters)}</p>
                </div>
              </div>
              <p className="rounded-xl border border-gold/30 bg-gold/5 p-3 text-xs leading-relaxed text-ink-soft">
                عدد الحسنات <strong>التقديري</strong> بحسب حديث «فله به حسنة، والحسنة بعشر أمثالها»: نحو {fmt(range.letters * 10)} حسنة. هذا تقدير مبني على عدّ حروف الرسم العثماني آلياً،
                والعلماء مختلفون في طريقة عدّ الحرف؛ والأجر الفعلي من علم الله وفضله.
              </p>
              {letterHadith && <HadithCard hadith={letterHadith} compact />}
              {!!plans?.length && (
                <label className="block">
                  <span className="mb-1 block text-xs text-ink-soft">احتسابها ضمن خطة ختمة (اختياري)</span>
                  <Select value={plan} onChange={(e) => setPlan(e.target.value)}>
                    <option value="">بدون خطة</option>
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </label>
              )}
              {alreadyToday && <Badge tone="amber">سجّلت قراءة هذا المقطع اليوم من قبل — سجّله مجدداً فقط إن قرأته مرة أخرى.</Badge>}
              <Button variant="primary" className="w-full" onClick={() => void save()}>
                نعم، قرأتها — سجّل
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Disclaimer className="mt-8" compact />
    </div>
  );
}
