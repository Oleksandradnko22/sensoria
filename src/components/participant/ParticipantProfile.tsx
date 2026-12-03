import { useEffect, useRef, useState } from "react";
import SaveMaterialsBeforeDeletion from "./SaveMaterialsBeforeDeletion";
import { createPortal } from "react-dom";
import { useModal } from "../author/public/useModal";
import Switch from "../ui/Switch";
import Avatar from "../ui/Avatar";
import { Icon, type IconName } from "../ui/Icon";
import ConfirmDialog from "../author/public/ConfirmDialog";
import { useSession } from "../../context/SessionContext";
import {
  updateProfile,
  updateEmail,
  updateAvatar,
  removeAvatar,
  changePassword,
  setInitialPassword,
  deleteAccount,
  isEmailConfirmed,
  hasPasswordAuth,
  getInitials,
  enrollMfa,
  verifyMfaEnrollment,
  unenrollMfa,
  listMfaFactors,
  type MfaEnrollment,
} from "../../lib/auth";
import { exportMyData, downloadAsJson } from "../../lib/dataExport";
import {
  fetchMyDeviceSessions,
  signOutOtherDevices,
  type DeviceSession,
} from "../../lib/deviceSessions";
import { pluralUk } from "../../utils/plural";
import { ACTIVE_SESSION_DAYS } from "../../utils/deviceSessionsView";
import { friendlyAuthError } from "../../utils/authErrors";
import { formatRelativeTime } from "../../utils/relativeTime";
import { clearSessionBookkeeping } from "../../utils/session";
import {
  fetchNotificationPrefs,
  saveNotificationPref,
  type NotificationPrefs,
} from "../../lib/notificationPrefs";
import { isPasswordValid as isPasswordRuleValid, PASSWORD_HINT } from "../../utils/passwordRules";
import { acceptLegal, saveNewContentTopics, withdrawConsent } from "../../lib/legalGate";
import { PARTICIPANT_ITEMS } from "../../data/consentTexts";
import MyLegalDocuments from "../legal/MyLegalDocuments";

// the themes of the catalog — picked by the person for the «Нові матеріали» email
const TOPICS: { id: string; label: string }[] = [
  { id: "stress", label: "Стрес" },
  { id: "anxiety", label: "Тривожність" },
  { id: "burnout", label: "Вигорання" },
  { id: "relationships", label: "Стосунки" },
  { id: "motivation", label: "Мотивація" },
  { id: "selfEsteem", label: "Самооцінка" },
  { id: "sleep", label: "Сон" },
  { id: "parenting", label: "Батьківство" },
];

type Toggle = { id: string; label: string; hint: string; icon: IconName; email: boolean };

// "Знижки та спеціальні пропозиції" removed — the promo-code feature it
// referred to isn't real (AuthorPromotion.tsx is still mock-only, no
// promo_codes table exists), so it was a dead toggle for something
// that could never actually notify anyone. Sasha's call to drop it.
// Push removed too — real web push needs a service worker + VAPID keys
// + a subscriptions table + doesn't work on iPhone Safari unless the
// site is installed as a PWA; Sasha's call to drop it rather than ship
// a toggle for something that was never going to send anything.
const initialNotifications: Toggle[] = [
  { id: "reply", label: "Відповідь автора на відгук", hint: "Лист, коли автор відповідає на ваш відгук.", icon: "comment", email: true },
  { id: "message", label: "Нове повідомлення від автора", hint: "Лист про нові повідомлення у вашій переписці з авторами.", icon: "mail", email: true },
  { id: "newContent", label: "Нові матеріали", hint: "Один лист на тиждень про нові програми, гайди та медитації. Відписатися можна в будь-якому листі.", icon: "sparkle", email: false },
];

// 2FA setup shown as a dialog over the page (not squeezed into the card):
// QR code, manual key, 6-digit code. Esc / backdrop / «Скасувати» abandon it.
function MfaSetupDialog({
  enrollment,
  code,
  onCode,
  busy,
  error,
  onConfirm,
  onCancel,
  inputClass,
}: {
  enrollment: MfaEnrollment;
  code: string;
  onCode: (v: string) => void;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  inputClass: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  useModal(root, () => !busy && onCancel());
  return createPortal(
    <div className="fixed inset-0 z-[100] bg-[#12172b]/45 flex items-center justify-center p-4" onClick={() => !busy && onCancel()}>
      <div
        ref={root}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mfa-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[420px] max-h-[92dvh] overflow-y-auto rounded-[26px] bg-white p-6 sm:p-7 shadow-[0_30px_80px_-30px_rgba(20,16,60,0.6)]"
      >
        <h3 id="mfa-title" className="text-[20px] font-bold text-[#12172b]">Двофакторна автентифікація</h3>
        <p className="text-[14px] text-black/70 mt-1.5 leading-relaxed">
          Відскануйте QR-код застосунком-автентифікатором (Google Authenticator, Authy тощо) або введіть ключ вручну.
        </p>
        <img src={enrollment.qrCode} alt="QR-код для 2FA" className="w-44 h-44 mx-auto mt-4 rounded-2xl ring-1 ring-[#ebe8ff] p-2 bg-white" />
        <div className="mt-2 text-[12px] text-black/70 text-center break-all font-mono select-all">{enrollment.secret}</div>
        <input
          value={code}
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label="6-значний код"
          data-autofocus
          onChange={(e) => onCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          onKeyDown={(e) => e.key === "Enter" && code.length === 6 && !busy && onConfirm()}
          placeholder="6-значний код"
          className={`${inputClass} text-center tracking-[0.3em] mt-4`}
        />
        {error && <p role="alert" className="mt-2 text-[14px] text-rose-700">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onCancel} disabled={busy} className="min-h-[44px] px-4 rounded-xl bg-white ring-1 ring-[#e3def9] text-[14px] font-semibold text-[#4338ca] hover:bg-[#faf9ff] disabled:opacity-50">
            Скасувати
          </button>
          <button onClick={onConfirm} disabled={busy || code.length !== 6} className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#3b6df0] to-[#7c5cf0] text-white text-[14px] font-semibold hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed">
            {busy ? "Перевіряємо…" : "Підтвердити"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function ParticipantProfile({ onOpenMaterial }: { onOpenMaterial?: (kind: "program" | "guide" | "meditation", id: string) => void } = {}) {
  const [deleteConsent, setDeleteConsent] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const session = useSession();
  const profile = session?.profile;

  // ── PERSONAL DATA ──────────────────────────────────────────────
  const [name, setName] = useState(profile?.name ?? "");
  const [email, setEmail] = useState(profile?.email ?? "");
  const [savingContact, setSavingContact] = useState(false);
  const [contactSaved, setContactSaved] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  // Separate from contactSaved: email changes need a confirmation-link
  // click before they actually take effect (Supabase's secure email
  // change), so "saved" alone would be misleading — this tells the
  // person to check their inbox instead, without also implying the
  // name change (if any) failed.
  const [emailConfirmPending, setEmailConfirmPending] = useState(false);

  // ── AVATAR ─────────────────────────────────────────────────────
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [removingAvatar, setRemovingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const avatarBusy = uploadingAvatar || removingAvatar;

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file next time
    if (!file || !session) return;
    setUploadingAvatar(true);
    setAvatarError(null);
    try {
      const updated = await updateAvatar(file);
      if (updated) session.refreshProfile(updated);
    } catch (err) {
      setAvatarError(friendlyAuthError(err, "Не вдалося завантажити фото."));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!session) return;
    setRemovingAvatar(true);
    setAvatarError(null);
    try {
      const updated = await removeAvatar();
      if (updated) session.refreshProfile(updated);
    } catch (err) {
      setAvatarError(friendlyAuthError(err, "Не вдалося видалити фото."));
    } finally {
      setRemovingAvatar(false);
    }
  };

  // Real signal from Supabase Auth (email_confirmed_at), not a fake
  // badge — see lib/auth.ts.
  const [emailConfirmed, setEmailConfirmed] = useState<boolean | null>(null);
  useEffect(() => {
    isEmailConfirmed().then(setEmailConfirmed);
  }, []);

  // Google accounts have no password to change — see lib/auth.ts's
  // hasPasswordAuth(). null = still loading (a skeleton is shown, so
  // neither form flashes for the wrong kind of account).
  const [passwordAuth, setPasswordAuth] = useState<boolean | null>(null);
  useEffect(() => {
    hasPasswordAuth().then(setPasswordAuth);
  }, []);
  const [showPassword, setShowPassword] = useState(false);

  const contactDirty = !!profile && (name.trim() !== profile.name || email.trim() !== profile.email);
  const contactValid = name.trim().length > 0 && /^\S+@\S+\.\S+$/.test(email.trim());

  // Keep the inputs in step with the stored profile (e.g. after the email
  // change is confirmed elsewhere), without touching what is being typed.
  useEffect(() => {
    if (profile) {
      setName(profile.name);
      setEmail(profile.email);
    }
  }, [profile?.name, profile?.email]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveContact = async () => {
    if (!profile || !session || savingContact || !contactDirty || !contactValid) return;
    setSavingContact(true);
    setContactError(null);
    setEmailConfirmPending(false);
    // Name first (a plain profile update), then the email (needs a
    // confirmation link). If the email step fails the name is already saved —
    // say exactly that instead of a vague failure.
    let nameSaved = false;
    try {
      const emailChanged = email.trim() !== profile.email;
      if (name.trim() !== profile.name) {
        const updated = await updateProfile({ name: name.trim() });
        if (updated) session.refreshProfile(updated);
        nameSaved = true;
      }
      if (emailChanged) {
        const updated = await updateEmail(email.trim());
        if (updated) session.refreshProfile(updated);
        // profile.email stays the old address until the link is clicked.
        setEmailConfirmPending(true);
      } else {
        setContactSaved(true);
        setTimeout(() => setContactSaved(false), 2500);
      }
    } catch (e) {
      const msg = friendlyAuthError(e, "Не вдалося зберегти.");
      setContactError(nameSaved ? `Ім'я збережено, але email не змінено: ${msg}` : msg);
    } finally {
      setSavingContact(false);
    }
  };

  // ── SECURITY ───────────────────────────────────────────────────
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // ── 2FA (TOTP) ─────────────────────────────────────────────────
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaLoading, setMfaLoading] = useState(true);
  const [mfaEnrollment, setMfaEnrollment] = useState<MfaEnrollment | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [confirmDisableMfa, setConfirmDisableMfa] = useState(false);

  const refreshMfaFactors = async () => {
    const factors = await listMfaFactors();
    setMfaFactorId(factors[0]?.id ?? null);
    setMfaLoading(false);
  };
  useEffect(() => {
    refreshMfaFactors();
  }, []);

  const startMfaEnroll = async () => {
    setMfaError(null);
    setMfaBusy(true);
    try {
      setMfaEnrollment(await enrollMfa());
    } catch (e) {
      console.error("[2FA enroll]", e);
      setMfaError(friendlyAuthError(e, "Не вдалося почати налаштування."));
    } finally {
      setMfaBusy(false);
    }
  };

  const confirmMfaEnroll = async () => {
    if (!mfaEnrollment || mfaCode.trim().length !== 6) return;
    setMfaBusy(true);
    setMfaError(null);
    try {
      await verifyMfaEnrollment(mfaEnrollment.factorId, mfaCode.trim());
      setMfaEnrollment(null);
      setMfaCode("");
      await refreshMfaFactors();
    } catch (e) {
      setMfaError(friendlyAuthError(e, "Невірний код."));
    } finally {
      setMfaBusy(false);
    }
  };

  const cancelMfaEnroll = () => {
    // drop the abandoned, never-verified factor right away (best effort)
    if (mfaEnrollment) unenrollMfa(mfaEnrollment.factorId).catch(() => undefined);
    setMfaEnrollment(null);
    setMfaCode("");
    setMfaError(null);
  };

  const handleDisableMfa = async () => {
    if (!mfaFactorId) return;
    setMfaBusy(true);
    setMfaError(null);
    try {
      await unenrollMfa(mfaFactorId);
      setMfaFactorId(null);
      setConfirmDisableMfa(false);
    } catch (e) {
      setMfaError(friendlyAuthError(e, "Не вдалося вимкнути."));
    } finally {
      setMfaBusy(false);
    }
  };

  const isInitialPasswordValid = isPasswordRuleValid(newPassword);

  const savePassword = async () => {
    if (!profile || !currentPassword || !isInitialPasswordValid || passwordSaving) return;
    setPasswordSaving(true);
    setPasswordError(null);
    try {
      await changePassword(profile.email, currentPassword, newPassword);
      setPasswordSaved(true);
      setCurrentPassword("");
      setNewPassword("");
      setTimeout(() => setPasswordSaved(false), 2500);
    } catch (e) {
      setPasswordError(friendlyAuthError(e, "Не вдалося змінити пароль."));
    } finally {
      setPasswordSaving(false);
    }
  };


  const saveInitialPassword = async () => {
    if (!isInitialPasswordValid || passwordSaving) return;
    setPasswordSaving(true);
    setPasswordError(null);
    try {
      await setInitialPassword(newPassword);
      setPasswordAuth(true);
      setNewPassword("");
      setPasswordSaved(true);
      setTimeout(() => setPasswordSaved(false), 2500);
    } catch (e) {
      setPasswordError(friendlyAuthError(e, "Не вдалося встановити пароль."));
    } finally {
      setPasswordSaving(false);
    }
  };

  // ── ACTIVE SESSIONS ────────────────────────────────────────────
  const [sessions, setSessions] = useState<DeviceSession[]>([]);
  const [sessionsState, setSessionsState] = useState<"loading" | "ready" | "error">("loading");
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [signingOutOthers, setSigningOutOthers] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const loadSessions = () => {
    if (!profile) return;
    setSessionsState("loading");
    fetchMyDeviceSessions(profile.id, { strict: true })
      .then((s) => {
        setSessions(s);
        setSessionsState("ready");
      })
      .catch(() => setSessionsState("error"));
  };
  useEffect(loadSessions, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSignOutOthers = async () => {
    if (!profile) return;
    setSigningOutOthers(true);
    setSignOutError(null);
    try {
      await signOutOtherDevices(profile.id);
      setSessions(await fetchMyDeviceSessions(profile.id));
    } catch (e) {
      setSignOutError(friendlyAuthError(e, "Не вдалося вийти з інших пристроїв."));
    } finally {
      setSigningOutOthers(false);
    }
  };

  // ── NOTIFICATIONS ──────────────────────────────────────────────
  const [notifications, setNotifications] = useState(initialNotifications);
  // Raw stored prefs (only the ids someone has actually touched) —
  // kept alongside the merged display list so a toggle-save only ever
  // writes the ids that exist, never invents entries for untouched rows.
  const [storedPrefs, setStoredPrefs] = useState<NotificationPrefs>({});
  const [prefsState, setPrefsState] = useState<"loading" | "ready" | "error">("loading");
  const [prefBusy, setPrefBusy] = useState<string | null>(null);
  const [prefError, setPrefError] = useState<string | null>(null);

  const loadPrefs = () => {
    if (!profile) return;
    setPrefsState("loading");
    fetchNotificationPrefs(profile.id, { strict: true })
      .then((prefs) => {
        setStoredPrefs(prefs);
        setNotifications((prev) => prev.map((n) => (prefs[n.id] ? { ...n, ...prefs[n.id] } : n)));
        setPrefsState("ready");
      })
      .catch(() => setPrefsState("error"));
  };
  useEffect(loadPrefs, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Optimistic, but rolled back (with a message) when the save fails, and
  // never reports success it did not get.
  const toggleNotification = async (id: string) => {
    if (!profile || prefBusy) return;
    const current = notifications.find((n) => n.id === id);
    if (!current) return;
    const nextValue = !current.email;
    setPrefError(null);
    setPrefBusy(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, email: nextValue } : n)));
    // «Нові матеріали» is the marketing_email consent itself (docs/consent-legal-spec.md, 4.5)
    let consentOk = true;
    if (id === "newContent") {
      try {
        if (nextValue) {
          const item = PARTICIPANT_ITEMS.find((i) => i.key === "p5");
          if (item) await acceptLegal("marketing_email", [item], 0, []);
        } else {
          await withdrawConsent("marketing_email");
        }
      } catch {
        consentOk = false;
      }
    }
    const ok = consentOk && (await saveNotificationPref(profile.id, id, { email: nextValue }, storedPrefs));
    if (ok) {
      setStoredPrefs((prev) => ({ ...prev, [id]: { email: nextValue } }));
    } else {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, email: current.email } : n)));
      setPrefError("Не вдалося зберегти налаштування. Спробуйте ще раз.");
    }
    setPrefBusy(null);
  };

  // «Мені цікаві теми» for the «Нові матеріали» email — chosen by the person, never derived from the test
  const storedTopics = ((storedPrefs as unknown as { topics?: string[] }).topics ?? []).filter((t) => TOPICS.some((x) => x.id === t));
  const [topicsBusy, setTopicsBusy] = useState(false);
  const toggleTopic = async (id: string) => {
    if (topicsBusy) return;
    const next = storedTopics.includes(id) ? storedTopics.filter((t) => t !== id) : [...storedTopics, id];
    setTopicsBusy(true);
    setPrefError(null);
    try {
      await saveNewContentTopics(next);
      setStoredPrefs((prev) => ({ ...prev, topics: next } as unknown as typeof prev));
    } catch (e) {
      setPrefError(e instanceof Error ? e.message : "Не вдалося зберегти теми.");
    } finally {
      setTopicsBusy(false);
    }
  };

  // ── DATA EXPORT ────────────────────────────────────────────────
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exported, setExported] = useState(false);
  const handleExport = async () => {
    if (!profile || exporting) return;
    setExporting(true);
    setExportError(null);
    setExported(false);
    try {
      const data = await exportMyData(profile.id);
      downloadAsJson(`sensoria-data-${profile.id}.json`, data);
      setExported(true);
    } catch (e) {
      setExportError(friendlyAuthError(e, "Не вдалося сформувати файл."));
    } finally {
      setExporting(false);
    }
  };

  // ── DELETE ACCOUNT ─────────────────────────────────────────────
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // Drives the fade-out below, right before the hard redirect — a real
  // browser navigation can't be animated, so this is the best that's
  // available: fade the content first instead of an instant cut.
  const [redirecting, setRedirecting] = useState(false);

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount();
      // A full page reload to "/" instead of relying on App.tsx's own
      // state (this is a leaf component with no access to its
      // setSession/setPage) — also the most robust option here:
      // guarantees no stale dashboard state survives in memory after
      // an account was just marked for deletion.
      clearSessionBookkeeping();
      setRedirecting(true);
      setTimeout(() => {
        window.location.href = "/";
      }, 200);
    } catch (e) {
      setDeleteError(friendlyAuthError(e, "Не вдалося видалити акаунт."));
      setConfirmDelete(false);
      setDeleting(false);
    }
  };

  const field =
    "w-full min-h-[46px] px-4 py-3 rounded-xl bg-[#faf9ff] ring-1 ring-[#e3def9] text-[16px] sm:text-[15px] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7c5cf0]";
  const card = "rounded-[26px] bg-white shadow-[0_10px_30px_-14px_rgba(60,60,140,0.28)] ring-1 ring-[#ebe8ff] p-5 sm:p-6";
  const primaryBtn =
    "min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#3b6df0] to-[#7c5cf0] text-white text-[14px] font-semibold shadow-[0_10px_24px_-12px_rgba(91,61,245,0.7)] hover:opacity-95 transition disabled:opacity-40 disabled:cursor-not-allowed";
  const darkBtn =
    "min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#3b6df0] to-[#7c5cf0] text-white text-[14px] font-semibold shadow-[0_10px_24px_-12px_rgba(91,61,245,0.7)] hover:opacity-95 transition disabled:opacity-40 disabled:cursor-not-allowed";

  return (
    <div className={`flex flex-col gap-6 ${redirecting ? "page-fade-out" : ""}`}>
      <div>
        <h1 className="text-[32px] font-bold leading-tight text-[#12172b]">Профіль</h1>
        <p className="mt-1 text-[15px] text-black/55">Особисті дані, безпека та сповіщення.</p>
      </div>

      {/* PERSONAL DATA + SECURITY */}
      <div className="grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-6 items-stretch">
        {/* PERSONAL DATA */}
        <section className={card} aria-labelledby="profile-personal">
          <SectionTitle id="profile-personal" icon="idcard" title="Особисті дані" hint="Ім’я, фото й пошта для входу." />

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="relative shrink-0">
              <Avatar
                avatarUrl={profile?.avatarUrl}
                initials={getInitials(name || "?")}
                className="w-20 h-20 text-[22px] text-white ring-4 ring-[#f1eeff]"
              />
              <span
                aria-hidden="true"
                className="absolute -right-0.5 -bottom-0.5 w-7 h-7 rounded-full bg-white ring-1 ring-[#e3def9] shadow-sm flex items-center justify-center text-[#6d5bd0]"
              >
                <Icon name="image" size={13} />
              </span>
            </div>
            <input ref={avatarInputRef} type="file" accept="image/*,.heic,.heif" className="hidden" onChange={handleAvatarChange} />
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={avatarBusy}
                  className="min-h-[44px] px-4 rounded-xl bg-white ring-1 ring-[#e3def9] hover:ring-[#c9bff7] text-[#4338ca] text-[14px] font-semibold transition disabled:opacity-50"
                >
                  {uploadingAvatar ? "Завантажуємо…" : "Змінити фото"}
                </button>
                {profile?.avatarUrl && (
                  <button
                    onClick={handleRemoveAvatar}
                    disabled={avatarBusy}
                    className="min-h-[44px] px-3 rounded-xl text-[14px] font-medium text-black/50 hover:text-rose-700 transition disabled:opacity-50"
                  >
                    {removingAvatar ? "Видаляємо…" : "Видалити фото"}
                  </button>
                )}
              </div>
              <p className="text-[12px] text-black/60">JPG, PNG, WebP або GIF до 5 МБ.</p>
            </div>
          </div>
          {avatarError && <p role="alert" className="text-[14px] text-rose-700 mt-2">{avatarError}</p>}

          <div className="flex flex-col gap-4 mt-5">
            <div>
              <label htmlFor="profile-name" className="block text-[13px] font-semibold text-[#2d2a5c] mb-2">Ім'я та прізвище</label>
              <input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={field} />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-2">
                <label htmlFor="profile-email" className="text-[13px] font-semibold text-[#2d2a5c]">Email</label>
                {emailConfirmed !== null && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[12px] font-medium ${
                      emailConfirmed ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {emailConfirmed ? "Підтверджено" : "Не підтверджено"}
                  </span>
                )}
              </div>
              <input id="profile-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={field} />
              <p className="mt-1.5 text-[12px] text-black/60">
                Використовується для входу — зміна вимагає підтвердження за посиланням, яке прийде на нову адресу.
              </p>
            </div>
          </div>

          {contactError && <p role="alert" className="mt-3 text-[14px] text-rose-700">{contactError}</p>}
          {emailConfirmPending && (
            <p role="status" className="mt-3 text-[14px] text-amber-800">
              Перевірте нову пошту — email зміниться після переходу за посиланням.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 mt-5">
            <button onClick={saveContact} disabled={savingContact || !contactDirty || !contactValid} className={primaryBtn}>
              {savingContact ? "Зберігаємо…" : "Зберегти зміни"}
            </button>
            {contactSaved && <span role="status" className="text-[14px] text-emerald-700">Збережено ✓</span>}
          </div>
        </section>

        {/* SECURITY */}
        <section className={card} aria-labelledby="profile-security">
          <SectionTitle id="profile-security" icon="shield" title="Безпека" hint="Пароль і код при вході." />

          {passwordAuth === null ? (
            <div className="mt-4 flex flex-col gap-3 animate-pulse" aria-busy="true" aria-label="Завантаження">
              <div className="h-11 rounded-xl bg-[#ece9fe]" />
              <div className="h-11 rounded-xl bg-[#ece9fe]" />
              <div className="h-11 w-40 rounded-xl bg-[#ece9fe]" />
            </div>
          ) : passwordAuth ? (
            <div className="flex flex-col gap-3">
              <div>
                <label htmlFor="pw-current" className="block text-[13px] font-semibold text-[#2d2a5c] mb-2">Поточний пароль</label>
                <input id="pw-current" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className={field} />
              </div>
              <div>
                <label htmlFor="pw-new" className="block text-[13px] font-semibold text-[#2d2a5c] mb-2">Новий пароль</label>
                <div className="relative">
                  <input id="pw-new" type={showPassword ? "text" : "password"} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={`${field} pr-24`} />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Сховати пароль" : "Показати пароль"}
                    aria-pressed={showPassword}
                    className="absolute right-1 top-0 h-[46px] px-3 flex items-center justify-center rounded-lg text-[#4338ca] hover:text-[#3730a3] text-[13px] font-semibold"
                  >
                    {showPassword ? "Сховати" : "Показати"}
                  </button>
                </div>
                <p className={`mt-1.5 text-[12px] ${newPassword.length > 0 && !isInitialPasswordValid ? "text-rose-700" : "text-black/60"}`}>
                  {PASSWORD_HINT}
                </p>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <button onClick={savePassword} disabled={passwordSaving || !currentPassword || !isInitialPasswordValid} className={darkBtn}>
                  {passwordSaving ? "Змінюємо…" : "Змінити пароль"}
                </button>
                {passwordSaved && <span role="status" className="text-[14px] text-emerald-700">Пароль оновлено ✓</span>}
              </div>
              {passwordError && <p role="alert" className="text-[14px] text-rose-700">{passwordError}</p>}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-[14px] text-black/70 leading-relaxed">
                Ви увійшли через Google, тож окремого пароля для Sensoria ще немає. Можна встановити його — після цього
                вхід за паролем працюватиме поряд із Google.
              </p>
              <div>
                <label htmlFor="pw-initial" className="block text-[13px] font-semibold text-[#2d2a5c] mb-2">Новий пароль</label>
                <div className="relative">
                  <input id="pw-initial" type={showPassword ? "text" : "password"} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={`${field} pr-24`} />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Сховати пароль" : "Показати пароль"}
                    aria-pressed={showPassword}
                    className="absolute right-1 top-0 h-[46px] px-3 flex items-center justify-center rounded-lg text-[#4338ca] hover:text-[#3730a3] text-[13px] font-semibold"
                  >
                    {showPassword ? "Сховати" : "Показати"}
                  </button>
                </div>
                <p className={`mt-1.5 text-[12px] ${newPassword.length > 0 && !isInitialPasswordValid ? "text-rose-700" : "text-black/60"}`}>
                  {PASSWORD_HINT}
                </p>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <button onClick={saveInitialPassword} disabled={passwordSaving || !isInitialPasswordValid} className={darkBtn}>
                  {passwordSaving ? "Зберігаємо…" : "Зберегти пароль"}
                </button>
                {passwordSaved && <span role="status" className="text-[14px] text-emerald-700">Пароль встановлено ✓</span>}
              </div>
              {passwordError && <p role="alert" className="text-[14px] text-rose-700">{passwordError}</p>}
            </div>
          )}

          {/* 2FA */}
          <div className="pt-4 mt-5 border-t border-[#f1eefb]">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[15px] font-semibold text-[#12172b]">Двофакторна автентифікація</div>
                <div className="text-[12px] text-black/60">Код із застосунку-автентифікатора при вході в акаунт</div>
              </div>
              {mfaLoading ? (
                <span className="w-11 h-6 rounded-full bg-black/[0.06] animate-pulse shrink-0" aria-hidden="true" />
              ) : (
                <Switch
                  touch
                  label="Двофакторна автентифікація"
                  on={!!mfaFactorId}
                  disabled={mfaBusy}
                  onClick={() => (mfaFactorId ? setConfirmDisableMfa(true) : startMfaEnroll())}
                />
              )}
            </div>

            {mfaError && !mfaEnrollment && <p role="alert" className="mt-2 text-[14px] text-rose-700">{mfaError}</p>}
          </div>
        </section>
      </div>

      {/* NOTIFICATIONS */}
      <section className={card} aria-labelledby="profile-notifications">
        <SectionTitle id="profile-notifications" icon="mail" title="Сповіщення" hint="" />
        <p className="-mt-2 text-[14px] text-black/55 max-w-[720px]">
          Оберіть, про що писати вам на пошту.
        </p>

        {prefsState === "loading" && (
          <div className="mt-4 flex flex-col gap-3 animate-pulse" aria-busy="true" aria-label="Завантаження сповіщень">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-12 rounded-xl bg-[#ece9fe]" />
            ))}
          </div>
        )}
        {prefsState === "error" && (
          <div role="alert" className="mt-4 text-[14px] text-rose-700">
            Не вдалося завантажити налаштування сповіщень.{" "}
            <button onClick={loadPrefs} className="underline font-medium">Спробувати ще раз</button>
          </div>
        )}
        {prefsState === "ready" && (
          <ul className="mt-3 divide-y divide-[#f1eefb]">
            {notifications.flatMap((n) => [
              <li key={n.id} className="flex items-center gap-3 sm:gap-4 py-3">
                <span aria-hidden="true" className="hidden sm:flex shrink-0 w-11 h-11 rounded-2xl bg-[#f1eeff] text-[#6d5bd0] items-center justify-center">
                  <Icon name={n.icon} size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold text-[#12172b]">{n.label}</div>
                  <div className="text-[13px] text-black/55">{n.hint}</div>
                </div>
                <Switch
                  touch
                  label={n.label}
                  on={n.email}
                  disabled={prefBusy !== null}
                  onClick={() => toggleNotification(n.id)}
                />
              </li>,
              ...(n.id === "newContent" && n.email ? [
              <li key="topics" className="pb-4 sm:pl-[60px]">
                <div className="text-[13px] font-semibold text-[#12172b]">Мені цікаві теми <span className="font-normal text-black/50">· необов’язково</span></div>
                <div className="text-[12px] text-black/55">Якщо нічого не обрано, пишемо про всі нові матеріали.</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {TOPICS.map((t) => {
                    const on = storedTopics.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        aria-pressed={on}
                        disabled={topicsBusy}
                        onClick={() => toggleTopic(t.id)}
                        className={`min-h-[36px] px-3 rounded-full text-[13px] font-semibold ring-1 transition-colors disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4338ca] ${on ? "bg-[#eef0fd] text-[#4338ca] ring-[#c9cffa]" : "text-black/65 ring-[#e5e7f5] hover:bg-[#f6f7ff]"}`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </li>,
              ] : []),
            ])}
            {/* always sent: they answer something the person asked for or protect the account */}
            <li className="flex items-center gap-3 sm:gap-4 py-3">
              <span aria-hidden="true" className="hidden sm:flex shrink-0 w-11 h-11 rounded-2xl bg-[#f1eeff] text-[#6d5bd0] items-center justify-center">
                <Icon name="shield" size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold text-[#12172b]">Підтримка й безпека акаунта</div>
                <div className="text-[13px] text-black/55">Відповіді на ваші звернення, підтвердження пошти, вхід і видалення акаунта.</div>
              </div>
              <span className="shrink-0 rounded-full bg-[#eef0fd] px-3 py-1 text-[12px] font-semibold text-[#4338ca]">Завжди</span>
            </li>
          </ul>
        )}
        {prefError && <p role="alert" className="mt-2 text-[14px] text-rose-700">{prefError}</p>}
      </section>

      <MyLegalDocuments role="participant" className={card} />

      {/* SESSIONS */}
      <section className={card} aria-labelledby="profile-sessions">

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 id="profile-sessions" className="text-[18px] font-bold text-[#12172b]">Активні сеанси</h2>
                <div className="text-[12px] text-black/60">
                  {sessionsState === "loading"
                    ? "Завантажуємо…"
                    : sessionsState === "error"
                    ? "Не вдалося завантажити"
                    : `${sessions.length} ${pluralUk(sessions.length, "пристрій", "пристрої", "пристроїв")} · користувалися акаунтом за останні ${ACTIVE_SESSION_DAYS} днів`}
                </div>
              </div>
              {sessionsState === "error" ? (
                <button onClick={loadSessions} className="min-h-[44px] px-2 text-[14px] font-semibold text-[#4338ca] hover:underline underline-offset-4">
                  Повторити
                </button>
              ) : (
                <button
                  onClick={() => setSessionsOpen((v) => !v)}
                  disabled={sessionsState !== "ready"}
                  aria-expanded={sessionsOpen}
                  className="min-h-[44px] px-2 text-[14px] font-semibold text-[#4338ca] hover:underline underline-offset-4 disabled:opacity-40"
                >
                  {sessionsOpen ? "Згорнути" : "Переглянути"}
                </button>
              )}
            </div>

            {sessionsOpen && sessionsState === "ready" && (
              <div className="mt-2 flex flex-col gap-3">
                {sessions.map((s) => (
                  <div key={s.id} className="rounded-2xl bg-[#faf9ff] px-4 py-3 text-[14px] ring-1 ring-[#f1eefb]">
                    <div className="font-semibold text-[#12172b]">
                      {s.label}
                      {s.isCurrentDevice && <span className="ml-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 text-[12px] font-semibold ring-1 ring-emerald-100">цей пристрій</span>}
                    </div>
                    <div className="text-black/60 text-[12px]">{formatRelativeTime(s.lastSeenAt)}</div>
                  </div>
                ))}
                {sessions.length > 1 && (
                  <button onClick={handleSignOutOthers} disabled={signingOutOthers} className="min-h-[44px] text-[14px] text-rose-700 hover:underline text-left w-fit disabled:opacity-50">
                    {signingOutOthers ? "Виходимо…" : "Вийти з усіх інших пристроїв"}
                  </button>
                )}
                {signOutError && <div role="alert" className="text-[14px] text-rose-700">{signOutError}</div>}
              </div>
            )}
      </section>

      {/* DATA + DELETE */}
      <div className="flex flex-col gap-6">
        <section className={card} aria-labelledby="profile-data">
          <SectionTitle id="profile-data" icon="note" title="Дані" hint="Копія даних, які Sensoria зберігає про ваш акаунт." />
          <div className="flex flex-wrap items-center gap-3 mt-4">
            <button onClick={handleExport} disabled={exporting} className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-white ring-1 ring-[#e3def9] hover:ring-[#c9bff7] font-semibold text-[#4338ca] text-[14px] font-medium hover:bg-[#e3e6fb] transition disabled:opacity-50">
              <Icon name="clip" size={16} />
              {exporting ? "Формуємо…" : "Завантажити мої дані"}
            </button>
            {exported && !exportError && <span role="status" className="text-[14px] text-emerald-700">Файл завантажено ✓</span>}
          </div>
          {exportError && <p role="alert" className="mt-2 text-[14px] text-rose-700">{exportError}</p>}
        </section>

        <section className={card} aria-labelledby="profile-delete">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 flex-1 items-start gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#f1eeff] text-[#5b3df5]"><Icon name="lock" size={20} /></span>
              <div className="min-w-0">
                <h2 id="profile-delete" className="text-[18px] font-bold text-[#12172b]">Видалення акаунту</h2>
                <p className="text-[14px] text-black/55">Протягом 14 днів після видалення акаунт можна відновити.</p>
              </div>
            </div>
            {!deleteOpen && (
              <button type="button" onClick={() => setDeleteOpen(true)} className="min-h-[44px] shrink-0 rounded-xl bg-white px-5 text-[14px] font-semibold text-rose-700 ring-1 ring-rose-200 transition hover:bg-rose-50">
                Видалити акаунт
              </button>
            )}
          </div>

          {deleteOpen && (
            <div className="mt-5 flex flex-col gap-5">
              {/* 1. what happens */}
              <div>
                <div className="text-[13px] font-semibold uppercase tracking-wide text-[#6d5bd0]">Що відбудеться</div>
                <ul className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                  {([
                    ["lock", "Одразу", "Доступ до Sensoria закривається, усі сеанси завершуються."],
                    ["refresh", "14 днів на відновлення", "Просто увійдіть знову. Запит повністю обробляємо до 30 днів."],
                    ["note", "Що видаляється", "Прогрес навчання, записи, відгуки й повідомлення."],
                    ["shield", "Що зберігається", "Відомості про придбане: доступ у новому акаунті повернемо через підтримку."],
                  ] as [IconName, string, string][]).map(([icon, t, d]) => (
                    <li key={t} className="flex items-start gap-3 rounded-2xl bg-[#faf9ff] px-3.5 py-3 ring-1 ring-[#f1eefb]">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f1eeff] text-[#6d5bd0]"><Icon name={icon} size={16} /></span>
                      <span className="min-w-0">
                        <span className="block text-[14px] font-semibold text-[#12172b]">{t}</span>
                        <span className="block text-[13px] leading-snug text-black/55">{d}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 2. keep the materials */}
              {profile?.id && <SaveMaterialsBeforeDeletion userId={profile.id} onOpen={onOpenMaterial} />}

              {/* 3. confirm (the same terms as in «Умови використання» and «Правила повернення коштів») */}
              <div className="border-t border-[#f1eefb] pt-4">
                <div className="text-[13px] font-semibold uppercase tracking-wide text-[#6d5bd0]">Підтвердження</div>
                <label className="mt-2.5 flex cursor-pointer items-start gap-2.5 text-[13px] leading-relaxed text-black/65">
                  <input type="checkbox" checked={deleteConsent} onChange={(e) => setDeleteConsent(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#6d5bd0]" />
                  <span>Я розумію, що після видалення акаунта можу втратити доступ до придбаних матеріалів, не маю щодо цього претензій і не претендую на повернення коштів, якщо від покупки минуло понад 14 днів.</span>
                </label>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    onClick={() => {
                      setDeleteError(null);
                      setConfirmDelete(true);
                    }}
                    disabled={deleting || !deleteConsent}
                    className="min-h-[44px] rounded-xl bg-white px-5 text-[14px] font-semibold text-rose-700 ring-1 ring-rose-200 transition hover:bg-rose-50 disabled:opacity-50"
                  >
                    Видалити акаунт
                  </button>
                  <button type="button" onClick={() => { setDeleteOpen(false); setDeleteConsent(false); }} className="min-h-[44px] rounded-xl px-4 text-[14px] font-semibold text-black/55 hover:text-black">
                    Скасувати
                  </button>
                </div>
                {deleteError && <p role="alert" className="mt-2 text-[14px] text-rose-700">{deleteError}</p>}
              </div>
            </div>
          )}
        </section>
      </div>

      {mfaEnrollment && (
        <MfaSetupDialog
          enrollment={mfaEnrollment}
          code={mfaCode}
          onCode={setMfaCode}
          busy={mfaBusy}
          error={mfaError}
          onConfirm={confirmMfaEnroll}
          onCancel={cancelMfaEnroll}
          inputClass={field}
        />
      )}

      {confirmDisableMfa && (
        <ConfirmDialog
          title="Вимкнути двофакторну автентифікацію?"
          text="Вхід в акаунт більше не вимагатиме коду з автентифікатора."
          confirmLabel="Так, вимкнути"
          busy={mfaBusy}
          onConfirm={handleDisableMfa}
          onCancel={() => !mfaBusy && setConfirmDisableMfa(false)}
        />
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="Видалити акаунт?"
          text={
            <ul className="flex flex-col gap-1.5">
              {[
                "Доступ закриється одразу, усі сеанси завершаться.",
                "Протягом 14 днів акаунт можна відновити: просто увійдіть знову.",
                "Після цього прогрес навчання, відгуки, записи й повідомлення буде видалено.",
                "Відомості про придбане збережуться: доступ можна повернути через підтримку.",
              ].map((t) => (
                <li key={t} className="flex gap-2.5">
                  <span aria-hidden="true" className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#7c5cf0]" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          }
          confirmLabel="Так, видалити"
          busy={deleting}
          onConfirm={handleDelete}
          onCancel={() => !deleting && setConfirmDelete(false)}
        />
      )}
    </div>
  );
}

// a section heading with an icon, the same as in the author's «Налаштування»
function SectionTitle({ id, icon, title, hint }: { id: string; icon: IconName; title: string; hint: string }) {
  return (
    <div className="mb-4 flex items-start gap-3.5">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#f1eeff] text-[#5b3df5]"><Icon name={icon} size={20} /></span>
      <div className="min-w-0">
        <h2 id={id} className="text-[18px] font-bold text-[#12172b]">{title}</h2>
        {hint && <p className="text-[14px] text-black/55">{hint}</p>}
      </div>
    </div>
  );
}
