import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bell, CloudUpload, Database, Download, Eye, LogIn, LogOut, Palette, Shield, Sun, Upload, UserRound, Wrench } from 'lucide-react';
import { useSettings } from '@/store/settings';
import { db } from '@/lib/db';
import { api, ApiError } from '@/lib/api';
import { syncNow } from '@/lib/sync';
import { createBackup, restoreBackup, validateBackup, wipeUserData } from '@/lib/backup';
import { requestNotificationPermission, showNotification } from '@/lib/reminders';
import { download } from '@/features/reports/export';
import { useOnline } from '@/hooks/data';
import { Badge, Button, Card, CardTitle, Dialog, DialogContent, DialogTrigger, Field, Input, SectionHeading, Select, Switch, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui';
import { fmt } from '@/lib/utils';

const DOW = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const hours = Array.from({ length: 24 }, (_, h) => h);
const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;

function AccountCard() {
  const s = useSettings();
  const online = useOnline();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useLiveQuery(() => db.activity.where('synced').equals(0).count(), []);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [delPass, setDelPass] = useState('');

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      const err = e as ApiError;
      const fields = err.fields ? Object.values(err.fields).flat().join(' ') : '';
      setMsg({ tone: 'err', text: `${err.message}${fields ? ` — ${fields}` : ''}` });
    } finally {
      setBusy(false);
    }
  };

  const doSync = () =>
    run(async () => {
      const r = await syncNow({ apiUrl: s.apiUrl, token: s.authToken });
      if (r.skipped) setMsg({ tone: 'err', text: r.reason === 'offline' ? 'لا يوجد اتصال الآن؛ ستتم المزامنة تلقائياً عند عودته.' : 'سجّل الدخول أولاً.' });
      else {
        setLastSync(new Date().toLocaleTimeString('ar'));
        setMsg({ tone: 'ok', text: `تمت المزامنة (${fmt(r.pushed)} سجل).` });
      }
    });

  if (s.account && s.authToken)
    return (
      <Card>
        <CardTitle icon={<UserRound size={16} />}>الحساب</CardTitle>
        <p className="text-sm">
          {s.account.name} — <span className="text-ink-soft">{s.account.email}</span>
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <Badge tone={pending ? 'amber' : 'green'}>{pending ? `${fmt(pending)} سجل بانتظار المزامنة` : 'كل السجلات متزامنة'}</Badge>
          {!online && <Badge tone="amber">غير متصل</Badge>}
          {lastSync && <span className="text-xs text-ink-faint">آخر مزامنة {lastSync}</span>}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={doSync} disabled={busy}>
            <CloudUpload size={15} /> زامن الآن
          </Button>
          <Button
            variant="ghost"
            onClick={() =>
              run(async () => {
                await api.logout(s.apiUrl, s.authToken!).catch(() => undefined);
                s.set({ authToken: null, account: null, role: 'user' });
              })
            }
          >
            <LogOut size={15} /> تسجيل الخروج
          </Button>
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="ghost" className="text-red-600">
                حذف الحساب
              </Button>
            </DialogTrigger>
            <DialogContent title="حذف الحساب نهائياً" description="سيُحذف حسابك وكل سجلاتك المحفوظة على الخادم، ولا يمكن التراجع. البيانات على هذا الجهاز تبقى إلا إن حذفتها من قسم البيانات.">
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    await api.deleteAccount(s.apiUrl, s.authToken!, delPass);
                    s.set({ authToken: null, account: null, role: 'user' });
                    setMsg({ tone: 'ok', text: 'حُذف الحساب من الخادم.' });
                  });
                }}
              >
                <Field label="أدخل كلمة المرور للتأكيد">
                  <Input type="password" value={delPass} onChange={(e) => setDelPass(e.target.value)} required autoComplete="current-password" />
                </Field>
                <Button type="submit" variant="danger" className="w-full" disabled={busy}>
                  نعم، احذف حسابي نهائياً
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
        {msg && <p className={`mt-3 text-sm ${msg.tone === 'ok' ? 'text-accent' : 'text-red-600'}`}>{msg.text}</p>}
      </Card>
    );

  return (
    <Card>
      <CardTitle icon={<UserRound size={16} />}>الحساب</CardTitle>
      <p className="mb-4 text-sm text-ink-soft">
        أنت في <strong>وضع الضيف</strong>: كل بياناتك محفوظة على هذا الجهاز فقط ويعمل التطبيق كاملاً دون حساب. أنشئ حساباً إن أردت المزامنة بين أجهزتك والنسخ الاحتياطي على الخادم.
      </p>
      <Field label="عنوان خادم غراس (API)" hint="مثال: https://api.example.com — اتركه فارغاً للاستخدام المحلي فقط.">
        <Input dir="ltr" value={s.apiUrl} onChange={(e) => s.set({ apiUrl: e.target.value.trim() })} placeholder="https://" />
      </Field>
      {s.apiUrl && (
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              if (mode === 'forgot') {
                const r = await api.forgotPassword(s.apiUrl, form.email);
                setMsg({ tone: 'ok', text: r.message || 'إن كان البريد مسجلاً فستصلك رسالة لإعادة تعيين كلمة المرور.' });
                return;
              }
              if (mode === 'register' && form.password !== form.confirm) throw new ApiError(422, 'كلمتا المرور غير متطابقتين.');
              const r =
                mode === 'login'
                  ? await api.login(s.apiUrl, { email: form.email, password: form.password })
                  : await api.register(s.apiUrl, { name: form.name, email: form.email, password: form.password, password_confirmation: form.confirm });
              s.set({ authToken: r.token, account: { email: r.user.email, name: r.user.name }, role: r.user.role ?? 'user' });
              setForm({ name: '', email: '', password: '', confirm: '' });
              void syncNow({ apiUrl: s.apiUrl, token: r.token }).catch(() => undefined);
            });
          }}
        >
          <div className="flex gap-1">
            {(
              [
                ['login', 'دخول'],
                ['register', 'حساب جديد'],
                ['forgot', 'نسيت كلمة المرور'],
              ] as const
            ).map(([k, l]) => (
              <button type="button" key={k} onClick={() => setMode(k)} className={`rounded-lg px-3 py-1.5 text-sm ${mode === k ? 'bg-accent text-accent-ink' : 'hover:bg-surface-2'}`}>
                {l}
              </button>
            ))}
          </div>
          {mode === 'register' && (
            <Field label="الاسم">
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoComplete="name" />
            </Field>
          )}
          <Field label="البريد الإلكتروني">
            <Input type="email" dir="ltr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required autoComplete="email" />
          </Field>
          {mode !== 'forgot' && (
            <Field label="كلمة المرور" hint={mode === 'register' ? 'ثمانية أحرف على الأقل' : undefined}>
              <Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            </Field>
          )}
          {mode === 'register' && (
            <Field label="تأكيد كلمة المرور">
              <Input type="password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} required minLength={8} autoComplete="new-password" />
            </Field>
          )}
          <Button type="submit" variant="primary" disabled={busy || !online} className="w-full">
            <LogIn size={15} /> {mode === 'login' ? 'دخول' : mode === 'register' ? 'إنشاء الحساب' : 'أرسل رابط إعادة التعيين'}
          </Button>
          {!online && <p className="text-xs text-amber-600">لا يوجد اتصال بالإنترنت.</p>}
        </form>
      )}
      {msg && <p className={`mt-3 text-sm ${msg.tone === 'ok' ? 'text-accent' : 'text-red-600'}`}>{msg.text}</p>}
    </Card>
  );
}

function DataCard() {
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const count = useLiveQuery(() => db.activity.count(), []);
  return (
    <Card>
      <CardTitle icon={<Database size={16} />}>البيانات والنسخ الاحتياطي</CardTitle>
      <p className="mb-4 text-sm text-ink-soft">عدد السجلات على هذا الجهاز: {fmt(count ?? 0)}. السجل لا يُحذف عند التراجع، بل يُضاف قيد تصحيح، فيمكن إعادة بناء كل الأرقام منه.</p>
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={async () => {
            const b = await createBackup();
            download(`ghiraas-backup-${b.createdAt.slice(0, 10)}.json`, JSON.stringify(b), 'application/json');
            setMsg('نُزّلت النسخة الاحتياطية.');
          }}
        >
          <Download size={15} /> تنزيل نسخة احتياطية
        </Button>
        <Button onClick={() => file.current?.click()}>
          <Upload size={15} /> استعادة من نسخة
        </Button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              const parsed = JSON.parse(await f.text());
              if (!validateBackup(parsed)) return setMsg('الملف ليس نسخة احتياطية صالحة من غراس.');
              const r = await restoreBackup(parsed);
              setMsg(`استُعيدت ${fmt(r.added)} سجلات جديدة، وتُجوهل ${fmt(r.skipped)} سجلاً موجوداً مسبقاً.`);
            } catch {
              setMsg('تعذّر قراءة الملف.');
            }
          }}
        />
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="ghost" className="text-red-600">
              حذف بياناتي من هذا الجهاز
            </Button>
          </DialogTrigger>
          <DialogContent title="حذف البيانات المحلية" description="ستُحذف سجلاتك وأهدافك وعلاماتك وأدعيتك الشخصية من هذا الجهاز نهائياً. يُنصح بتنزيل نسخة احتياطية أولاً.">
            <Button
              variant="danger"
              className="w-full"
              onClick={async () => {
                await wipeUserData();
                setMsg('حُذفت البيانات من هذا الجهاز.');
              }}
            >
              احذف نهائياً
            </Button>
          </DialogContent>
        </Dialog>
      </div>
      {msg && <p className="mt-3 text-sm text-accent">{msg}</p>}
    </Card>
  );
}

function RemindersCard() {
  const s = useSettings();
  const [perm, setPerm] = useState<string>(() => ('Notification' in window ? Notification.permission : 'unsupported'));
  return (
    <Card>
      <CardTitle icon={<Bell size={16} />}>التذكيرات</CardTitle>
      <p className="mb-3 text-sm text-ink-soft">تذكيرات هادئة بلا أصوات. تعمل والتطبيق مفتوح أو مثبّت؛ وصولها والتطبيق مغلق تماماً يتطلب حساباً وخادماً يدعم الإشعارات الفورية.</p>
      {perm === 'unsupported' ? (
        <p className="text-sm text-amber-600">هذا المتصفح لا يدعم الإشعارات.</p>
      ) : (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Switch
            checked={s.notificationsEnabled && perm === 'granted'}
            onCheckedChange={async (v) => {
              if (v) {
                const ok = await requestNotificationPermission();
                setPerm(Notification.permission);
                s.set({ notificationsEnabled: ok });
              } else s.set({ notificationsEnabled: false });
            }}
            label="تفعيل التذكيرات"
          />
          {perm === 'denied' && <span className="text-xs text-amber-600">الإشعارات محظورة من إعدادات المتصفح.</span>}
          {s.notificationsEnabled && perm === 'granted' && (
            <Button size="sm" variant="ghost" onClick={() => void showNotification('غِراس', 'هكذا يبدو التذكير — هادئ وبلا صوت.')}>
              تجربة
            </Button>
          )}
        </div>
      )}
      <ul className="divide-y divide-line">
        {s.reminders.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 py-2.5">
            <Switch checked={r.enabled} onCheckedChange={(v) => s.setReminder(r.id, { enabled: v })} label={r.label} id={`rem-${r.id}`} />
            <Input type="time" value={r.time} onChange={(e) => s.setReminder(r.id, { time: e.target.value })} className="ms-auto w-28" aria-label={`وقت ${r.label}`} />
            <Select value={r.days.length ? String(r.days[0]) : 'all'} onChange={(e) => s.setReminder(r.id, { days: e.target.value === 'all' ? [] : [Number(e.target.value)] })} className="w-32" aria-label="الأيام">
              <option value="all">كل يوم</option>
              {DOW.map((d, i) => (
                <option key={i} value={i}>
                  {d} فقط
                </option>
              ))}
            </Select>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function SettingsPage() {
  const s = useSettings();
  const zones = useMemo(() => {
    try {
      return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf('timeZone');
    } catch {
      return [s.day.timeZone];
    }
  }, [s.day.timeZone]);

  return (
    <div className="space-y-5">
      <SectionHeading eyebrow="تفضيلاتك" title="الإعدادات" />
      <Tabs defaultValue="general" dir="rtl">
        <TabsList className="no-scrollbar overflow-x-auto">
          <TabsTrigger value="general">العرض</TabsTrigger>
          <TabsTrigger value="day">اليوم والوقت</TabsTrigger>
          <TabsTrigger value="reminders">التذكيرات</TabsTrigger>
          <TabsTrigger value="account">الحساب والبيانات</TabsTrigger>
          <TabsTrigger value="privacy">الخصوصية</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="mt-4 space-y-4">
          <Card>
            <CardTitle icon={<Palette size={16} />}>المظهر</CardTitle>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="السمة">
                <Select value={s.theme} onChange={(e) => s.set({ theme: e.target.value as typeof s.theme })}>
                  <option value="auto">تلقائي حسب الوقت</option>
                  <option value="light">فاتح</option>
                  <option value="dark">داكن</option>
                </Select>
              </Field>
              <Field label="المؤثرات الحركية">
                <Select value={s.effects} onChange={(e) => s.set({ effects: e.target.value as typeof s.effects })}>
                  <option value="full">كاملة</option>
                  <option value="reduced">مخففة</option>
                  <option value="off">بدون</option>
                </Select>
              </Field>
              <Field label="الحديقة">
                <Select value={s.scene} onChange={(e) => s.set({ scene: e.target.value as typeof s.scene })}>
                  <option value="auto">تلقائي (ثلاثي الأبعاد إن دعمه الجهاز)</option>
                  <option value="3d">ثلاثية الأبعاد دائماً</option>
                  <option value="2d">ثنائية الأبعاد (أخف)</option>
                </Select>
              </Field>
              <Field label={`حجم الخط العام: ${Math.round(s.fontScale * 100)}٪`}>
                <input type="range" min={0.85} max={1.3} step={0.05} value={s.fontScale} onChange={(e) => s.set({ fontScale: Number(e.target.value) })} className="w-full accent-[var(--accent)]" />
              </Field>
              <Field label={`حجم خط المصحف: ${Math.round(s.quranFontScale * 100)}٪`}>
                <input type="range" min={0.8} max={2.2} step={0.1} value={s.quranFontScale} onChange={(e) => s.set({ quranFontScale: Number(e.target.value) })} className="w-full accent-[var(--accent)]" />
              </Field>
              <Field label="الاسم الذي تُحيّا به (اختياري)">
                <Input value={s.displayName} onChange={(e) => s.set({ displayName: e.target.value })} />
              </Field>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Switch checked={s.latinDigits} onCheckedChange={(v) => s.set({ latinDigits: v })} label="أرقام لاتينية (123)" />
            </div>
          </Card>
          <Card>
            <CardTitle icon={<Sun size={16} />}>المسبحة</CardTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              <Switch checked={s.haptics} onCheckedChange={(v) => s.set({ haptics: v })} label="الاهتزاز الخفيف عند العدّ" />
              <Switch checked={s.wakeLock} onCheckedChange={(v) => s.set({ wakeLock: v })} label="إبقاء الشاشة مضاءة أثناء العدّ" />
              <Switch checked={s.autoAdvance} onCheckedChange={(v) => s.set({ autoAdvance: v })} label="الانتقال للذكر التالي تلقائياً" />
            </div>
            <div className="mt-4 max-w-sm">
              <Field label={`الحماية من الضغط المزدوج: ${s.tapGuardMs} ملّي ثانية`} hint="يتجاهل الضغطة الثانية إذا جاءت أسرع من هذا.">
                <input type="range" min={0} max={300} step={10} value={s.tapGuardMs} onChange={(e) => s.set({ tapGuardMs: Number(e.target.value) })} className="w-full accent-[var(--accent)]" />
              </Field>
            </div>
            <p className="mt-3 text-xs text-ink-faint">لا يستخدم التطبيق موسيقى ولا أصوات آلات.</p>
          </Card>
        </TabsContent>

        <TabsContent value="day" className="mt-4">
          <Card>
            <CardTitle>اليوم والوقت</CardTitle>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="المنطقة الزمنية">
                <Select value={s.day.timeZone} onChange={(e) => s.setDay({ timeZone: e.target.value })} dir="ltr">
                  {zones.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="بداية اليوم في التطبيق" hint="مثلاً الثالثة فجراً، ليُحسب قيام الليل من اليوم نفسه.">
                <Select value={s.day.dayStartHour} onChange={(e) => s.setDay({ dayStartHour: Number(e.target.value) })}>
                  {hours.slice(0, 7).map((h) => (
                    <option key={h} value={h}>
                      {hh(h)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="وقت الصباح">
                <div className="flex items-center gap-2">
                  <Select value={s.day.morningStart} onChange={(e) => s.setDay({ morningStart: Number(e.target.value) })} aria-label="بداية الصباح">
                    {hours.map((h) => (
                      <option key={h} value={h}>
                        {hh(h)}
                      </option>
                    ))}
                  </Select>
                  إلى
                  <Select value={s.day.morningEnd} onChange={(e) => s.setDay({ morningEnd: Number(e.target.value) })} aria-label="نهاية الصباح">
                    {hours.map((h) => (
                      <option key={h} value={h}>
                        {hh(h)}
                      </option>
                    ))}
                  </Select>
                </div>
              </Field>
              <Field label="وقت المساء">
                <div className="flex items-center gap-2">
                  <Select value={s.day.eveningStart} onChange={(e) => s.setDay({ eveningStart: Number(e.target.value) })} aria-label="بداية المساء">
                    {hours.map((h) => (
                      <option key={h} value={h}>
                        {hh(h)}
                      </option>
                    ))}
                  </Select>
                  إلى
                  <Select value={s.day.eveningEnd} onChange={(e) => s.setDay({ eveningEnd: Number(e.target.value) })} aria-label="نهاية المساء">
                    {hours.map((h) => (
                      <option key={h} value={h}>
                        {hh(h)}
                      </option>
                    ))}
                  </Select>
                </div>
              </Field>
              <Field label="أول أيام الأسبوع">
                <Select value={s.day.weekStart} onChange={(e) => s.setDay({ weekStart: Number(e.target.value) })}>
                  {[6, 0, 1].map((d) => (
                    <option key={d} value={d}>
                      {DOW[d]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <p className="mt-3 text-xs text-ink-faint">أوقات الأذكار تقريبية للتنظيم؛ يختلف أهل العلم في تحديد وقت أذكار الصباح والمساء بدقة.</p>
          </Card>
        </TabsContent>

        <TabsContent value="reminders" className="mt-4">
          <RemindersCard />
        </TabsContent>

        <TabsContent value="account" className="mt-4 space-y-4">
          <AccountCard />
          <DataCard />
          {import.meta.env.DEV && (
            <Card>
              <CardTitle icon={<Wrench size={16} />}>وضع التطوير: الدور المحلي</CardTitle>
              <p className="mb-3 text-xs text-ink-faint">يظهر في بيئة التطوير فقط لتجربة لوحة الإدارة دون خادم. في الإنتاج يأتي الدور من الخادم بعد تسجيل الدخول.</p>
              <Select value={s.role} onChange={(e) => s.set({ role: e.target.value as typeof s.role })} className="max-w-xs">
                <option value="user">مستخدم</option>
                <option value="editor">محرر محتوى</option>
                <option value="reviewer">مراجع شرعي</option>
                <option value="admin">مدير</option>
              </Select>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="privacy" className="mt-4">
          <Card>
            <CardTitle icon={<Shield size={16} />}>الخصوصية</CardTitle>
            <ul className="list-disc space-y-2 pr-5 text-sm text-ink-soft">
              <li>سجل أعمالك خاص بك افتراضياً، ومحفوظ على جهازك. لا يُرسل إلى أي خادم إلا إن أنشأت حساباً بنفسك.</li>
              <li>لا توجد لوحات ترتيب ولا مقارنة بين المستخدمين.</li>
              <li>لا يستخدم التطبيق أدوات تتبع أو إعلانات.</li>
              <li>يمكنك تصدير بياناتك أو حذفها في أي وقت.</li>
            </ul>
            <div className="mt-4">
              <Switch checked={s.shareHidesPersonal} onCheckedChange={(v) => s.set({ shareHidesPersonal: v })} label="إخفاء اسمي عند مشاركة التقارير" />
            </div>
            <p className="mt-3 flex items-center gap-1 text-xs text-ink-faint">
              <Eye size={13} /> ما تشاركه هو ملخص أرقام فقط تختار أنت إرساله.
            </p>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
