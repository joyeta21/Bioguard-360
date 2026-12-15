import { useEffect, useMemo, useState } from 'react';
import {
  ShieldAlert,
  QrCode,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Wifi,
  WifiOff,
  Volume2,
  Users,
  BarChart3,
  Cpu,
  Coins,
  FileText,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  AlertRecord,
  AuditEvent,
  CoverRecord,
  HazardClassId,
  LanguageCode,
  SectorId,
  WasteItemRule,
} from './types';
import {
  CONFUSION_MATRIX_DATA,
  HAZARD_CLASSES,
  INITIAL_ALERTS,
  INITIAL_COVERS,
  INITIAL_EVENTS,
  SECTOR_PROFILES,
  SUPERVISORS,
} from './data/rulesAndDemo';
import { QRCodeCard } from './components/QRCodeCard';
import { QRScannerBox } from './components/QRScannerBox';
import { playAlarmBeep, speakWarning } from './utils/voiceAlert';

type TabId =
  | 'l1-source'
  | 'l2-handler'
  | 'l3-supervisor'
  | 'l4-endgate'
  | 'l5-community'
  | 'register'
  | 'insights';

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('l1-source');
  const [sector, setSector] = useState<SectorId>('hospital');
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [offlineMode, setOfflineMode] = useState<boolean>(false);

  const [covers, setCovers] = useState<CoverRecord[]>(() => {
    const saved = localStorage.getItem('bg360_covers');
    return saved ? JSON.parse(saved) : INITIAL_COVERS;
  });
  const [events, setEvents] = useState<AuditEvent[]>(() => {
    const saved = localStorage.getItem('bg360_events');
    return saved ? JSON.parse(saved) : INITIAL_EVENTS;
  });
  const [alerts, setAlerts] = useState<AlertRecord[]>(() => {
    const saved = localStorage.getItem('bg360_alerts');
    return saved ? JSON.parse(saved) : INITIAL_ALERTS;
  });

  // L1 Source state
  const [selectedItemId, setSelectedItemId] = useState<string>(SECTOR_PROFILES.hospital.items[0].id);
  const [selectedBinClass, setSelectedBinClass] = useState<HazardClassId>('sharps');
  const [wrongBinAlarm, setWrongBinAlarm] = useState<boolean>(false);
  const [lastIssuedCover, setLastIssuedCover] = useState<CoverRecord | null>(covers[0] || null);
  const [issuerName, setIssuerName] = useState('Ramesh (Demo)');
  const [siteName, setSiteName] = useState('Ward 3 — General Medicine');

  // L2 Handler state
  const [scannedCover, setScannedCover] = useState<CoverRecord | null>(null);
  const [handlerMessage, setHandlerMessage] = useState<string | null>(null);

  // L3 Supervisor state
  const [sendBackReason, setSendBackReason] = useState('Secondary seal label missing');

  // L4 End Gate state
  const [gateResult, setGateResult] = useState<{
    status: 'ACCEPTED' | 'REJECTED';
    title: string;
    detail: string;
    cover?: CoverRecord;
  } | null>(null);

  // L5 Community state
  const [tokens, setTokens] = useState<number>(12);
  const [communityMsg, setCommunityMsg] = useState<string | null>(null);

  // Simulation Console state
  const [simFillLevel, setSimFillLevel] = useState<number>(64);
  const [simWeightKg, setSimWeightKg] = useState<number>(4.2);
  const [simDeviceOnline, setSimDeviceOnline] = useState<boolean>(true);

  useEffect(() => {
    localStorage.setItem('bg360_covers', JSON.stringify(covers));
  }, [covers]);

  useEffect(() => {
    localStorage.setItem('bg360_events', JSON.stringify(events));
  }, [events]);

  useEffect(() => {
    localStorage.setItem('bg360_alerts', JSON.stringify(alerts));
  }, [alerts]);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  const currentSector = SECTOR_PROFILES[sector];
  const selectedItem: WasteItemRule = useMemo(() => {
    return (
      currentSector.items.find((i) => i.id === selectedItemId) || currentSector.items[0]
    );
  }, [currentSector, selectedItemId]);

  const isLowConfidence = selectedItem.confidence < 0.75;
  const isSharpsDetected = Boolean(selectedItem.isSharp);

  const nowTime = () =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const logEvent = (
    personName: string,
    stage: string,
    action: string,
    targetId: string,
    result: AuditEvent['result'] = 'OK'
  ) => {
    const newEvt: AuditEvent = {
      eventId: `EVT-${Math.floor(1000 + Math.random() * 9000)}`,
      personName,
      supervisorName: 'Anitha (Demo Supervisor)',
      stage,
      action,
      targetId,
      site: siteName,
      timestamp: nowTime(),
      result,
      offlineQueued: offlineMode,
    };
    setEvents((prev) => [newEvt, ...prev]);
  };

  const raiseAlert = (
    type: AlertRecord['type'],
    priority: AlertRecord['priority'],
    targetId: string,
    description: string
  ) => {
    const newAlert: AlertRecord = {
      id: `ALT-${Math.floor(100 + Math.random() * 900)}`,
      type,
      priority,
      site: siteName,
      targetId,
      description,
      time: nowTime(),
      status: 'OPEN',
    };
    setAlerts((prev) => [newAlert, ...prev]);
  };

  // L1: Handle Sector Switch
  const handleSectorChange = (newSector: SectorId) => {
    setSector(newSector);
    const firstItem = SECTOR_PROFILES[newSector].items[0];
    setSelectedItemId(firstItem.id);
    setSelectedBinClass(firstItem.hazardClass);
    setWrongBinAlarm(false);
  };

  // L1: Handle Item Selection + Sharps Guard
  const handleSelectItem = (item: WasteItemRule) => {
    setSelectedItemId(item.id);
    setSelectedBinClass(item.hazardClass);
    setWrongBinAlarm(false);
    if (item.isSharp && language !== 'icon') {
      speakWarning(HAZARD_CLASSES.sharps.warning[language], language);
    }
  };

  // L1: Issue Cover & QR
  const handleIssueCover = () => {
    if (isSharpsDetected && selectedBinClass !== 'sharps') {
      setWrongBinAlarm(true);
      playAlarmBeep();
      raiseAlert(
        'SHARPS_WRONG_BIN',
        'CRITICAL',
        selectedItem.name,
        `Sharps item (${selectedItem.name}) placed in ${HAZARD_CLASSES[selectedBinClass].label} bin!`
      );
      logEvent(issuerName, 'L1 Source', `WRONG-BIN ALARM: ${selectedItem.name}`, 'ALARM', 'ALERT');
      return;
    }

    setWrongBinAlarm(false);
    const newId = `BG-COV-${Math.floor(1050 + Math.random() * 8900)}`;
    const newCover: CoverRecord = {
      coverId: newId,
      hazardClass: selectedItem.hazardClass,
      contextId: sector,
      issuerId: 'USR-101',
      issuerName,
      site: siteName,
      item: selectedItem.name,
      createdAt: nowTime(),
      status: isLowConfidence ? 'ON_HOLD' : 'ISSUED',
      approvalStatus: 'NONE',
      loopCount: 0,
    };

    setCovers((prev) => [newCover, ...prev]);
    setLastIssuedCover(newCover);

    if (isLowConfidence) {
      raiseAlert(
        'LOW_CONFIDENCE',
        'HIGH',
        newId,
        `Low confidence (${selectedItem.confidence}) on ${selectedItem.name}; escalated to supervisor.`
      );
      logEvent(issuerName, 'L1 Source', `Escalated low-confidence item ${newId}`, newId, 'ESCALATED');
    } else {
      logEvent(
        issuerName,
        'L1 Source',
        `Issued ${HAZARD_CLASSES[selectedItem.hazardClass].label} cover ${newId}`,
        newId,
        'OK'
      );
    }
  };

  // L2: Scan Cover QR
  const handleHandlerScan = (payload: string) => {
    setHandlerMessage(null);
    // Expected format: BG360:COVER:<coverId>:<hazardClass>:<contextId>
    const parts = payload.split(':');
    const coverId = parts.length >= 3 && parts[1] === 'COVER' ? parts[2] : payload;
    const found = covers.find((c) => c.coverId === coverId);
    if (!found) {
      setScannedCover(null);
      setHandlerMessage(`Unknown cover QR: ${payload}`);
      return;
    }
    setScannedCover(found);
    const meta = HAZARD_CLASSES[found.hazardClass];
    if (language !== 'icon') {
      speakWarning(meta.warning[language], language);
    }
    logEvent('Lakshmi (Cleaner)', 'L2 Handler', `Scanned cover ${found.coverId}`, found.coverId, 'OK');
  };

  const handleAcknowledgeWarning = () => {
    if (!scannedCover) return;
    setCovers((prev) =>
      prev.map((c) =>
        c.coverId === scannedCover.coverId
          ? {
              ...c,
              status: c.status === 'ISSUED' ? 'COLLECTED' : c.status,
              acknowledgedBy: 'Lakshmi (Cleaner)',
              acknowledgedAt: nowTime(),
            }
          : c
      )
    );
    logEvent(
      'Lakshmi (Cleaner)',
      'L2 Handler',
      `Acknowledged ${HAZARD_CLASSES[scannedCover.hazardClass].label} warning`,
      scannedCover.coverId,
      'OK'
    );
    setHandlerMessage('Acknowledgement logged. Safe handling confirmed.');
  };

  const handleReportHiddenHazard = () => {
    if (!scannedCover) return;
    raiseAlert(
      'HIDDEN_HAZARD',
      'CRITICAL',
      scannedCover.coverId,
      `Hidden hazard reported in ${scannedCover.coverId} (issued by ${scannedCover.issuerName} at ${scannedCover.site}).`
    );
    logEvent(
      'Lakshmi (Cleaner)',
      'L2 Handler',
      `Reported HIDDEN HAZARD in ${scannedCover.coverId}`,
      scannedCover.coverId,
      'ALERT'
    );
    setHandlerMessage('Hidden hazard alert sent to Supervisor & Waste Officer.');
  };

  // L3: Supervisor Approve / Send Back
  const handleApproveCover = (coverId: string) => {
    const token = `APR-${Math.floor(1000 + Math.random() * 9000)}-VALID`;
    setCovers((prev) =>
      prev.map((c) =>
        c.coverId === coverId
          ? {
              ...c,
              status: 'APPROVED',
              approvalToken: token,
              approvalStatus: 'ACTIVE',
            }
          : c
      )
    );
    logEvent(
      'Anitha (Demo Supervisor)',
      'L3 Supervisor',
      `Approved ${coverId} & generated Approval QR (${token})`,
      coverId,
      'OK'
    );
  };

  const handleSendBackCover = (coverId: string) => {
    setCovers((prev) =>
      prev.map((c) => {
        if (c.coverId !== coverId) return c;
        const nextLoop = c.loopCount + 1;
        if (nextLoop >= 2) {
          raiseAlert(
            'DOUBLE_SEND_BACK',
            'CRITICAL',
            coverId,
            `Container ${coverId} sent back ${nextLoop} times. Biomedical Waste Officer alerted.`
          );
        }
        return {
          ...c,
          status: 'SENT_BACK',
          approvalStatus: c.approvalToken ? 'REVOKED' : 'NONE',
          loopCount: nextLoop,
          sendBackReason: sendBackReason || 'Verification failed',
        };
      })
    );
    logEvent(
      'Anitha (Demo Supervisor)',
      'L3 Supervisor',
      `Sent back ${coverId} (${sendBackReason}) — prior QR revoked`,
      coverId,
      'REJECTED'
    );
  };

  // L4: End Gate QR Validation
  const handleEndGateScan = (payload: string) => {
    if (payload === 'NO_QR') {
      raiseAlert(
        'MISSING_QR_AT_GATE',
        'CRITICAL',
        'UNAPPROVED-CONTAINER',
        'Container arrived at End Gate without an Approval QR. Rejected!'
      );
      logEvent('Manoj (End Gate)', 'L4 End Gate', 'Rejected container: NO QR', 'NONE', 'REJECTED');
      setGateResult({
        status: 'REJECTED',
        title: 'REJECTED: No Approval QR',
        detail: 'Container has no valid supervisor approval QR. Alert raised and returned to review.',
      });
      return;
    }

    // Expected: BG360:APPROVAL:<coverId>:<token>
    const parts = payload.split(':');
    if (parts.length < 4 || parts[0] !== 'BG360' || parts[1] !== 'APPROVAL') {
      logEvent('Manoj (End Gate)', 'L4 End Gate', `Rejected unknown/fake QR: ${payload}`, payload, 'REJECTED');
      setGateResult({
        status: 'REJECTED',
        title: 'REJECTED: Unknown or Fake QR',
        detail: `Payload "${payload}" is not a valid BIOGUARD 360 Approval QR. Flagged.`,
      });
      return;
    }

    const [, , coverId, token] = parts;
    const found = covers.find((c) => c.coverId === coverId);

    if (!found) {
      setGateResult({
        status: 'REJECTED',
        title: 'REJECTED: Unknown Container',
        detail: `Container ${coverId} not found in registry.`,
      });
      return;
    }

    if (found.approvalStatus === 'REVOKED' || found.status === 'SENT_BACK') {
      logEvent('Manoj (End Gate)', 'L4 End Gate', `Rejected REVOKED QR for ${coverId}`, coverId, 'REJECTED');
      setGateResult({
        status: 'REJECTED',
        title: 'REJECTED: Approval Cancelled (Sent Back)',
        detail: `Token ${token} was revoked when supervisor sent ${coverId} back.`,
        cover: found,
      });
      return;
    }

    if (found.approvalStatus === 'USED' || found.status === 'RECEIVED') {
      setGateResult({
        status: 'REJECTED',
        title: 'ALREADY RECEIVED',
        detail: `Handover already recorded for ${coverId} at ${found.receivedAt} by ${found.receivedBy}.`,
        cover: found,
      });
      return;
    }

    if (found.approvalStatus !== 'ACTIVE' || found.approvalToken !== token) {
      setGateResult({
        status: 'REJECTED',
        title: 'REJECTED: Invalid Approval Token',
        detail: `Container ${coverId} is not currently approved for handover.`,
        cover: found,
      });
      return;
    }

    // Valid & Unused Approval QR -> Accept!
    const recvTime = nowTime();
    setCovers((prev) =>
      prev.map((c) =>
        c.coverId === coverId
          ? {
              ...c,
              status: 'RECEIVED',
              approvalStatus: 'USED',
              receivedBy: 'Manoj (End Gate)',
              receivedAt: recvTime,
            }
          : c
      )
    );
    logEvent('Manoj (End Gate)', 'L4 End Gate', `Accepted ${coverId} — Digital Handover Manifest issued`, coverId, 'OK');
    setGateResult({
      status: 'ACCEPTED',
      title: 'ACCEPTED: Digital Handover Manifest Issued',
      detail: `Verified by Manoj (End Gate) at ${recvTime}. Destination: ${SECTOR_PROFILES[found.contextId].endPoint}.`,
      cover: found,
    });
  };

  // L5: Community Return
  const handleCommunityReturn = (itemType: 'clean_bottle' | 'clean_cover' | 'medical_vial') => {
    if (itemType === 'medical_vial') {
      playAlarmBeep();
      raiseAlert(
        'REFUSED_MEDICAL_COMMUNITY',
        'HIGH',
        'COMMUNITY-POINT',
        'Medicine vial / IV bottle refused at community point and flagged as hazardous waste.'
      );
      logEvent('Public User (Masked)', 'L5 Community', 'REFUSED medical vial at community point', 'COMMUNITY', 'REJECTED');
      setCommunityMsg('REFUSED: Medicine vials, IV bottles & fluids are hazardous waste. No tokens issued.');
      return;
    }
    setTokens((t) => t + 1);
    logEvent('Public User (Masked)', 'L5 Community', `Returned ${itemType} (+1 Simulated Re 1 token)`, 'COMMUNITY', 'OK');
    setCommunityMsg('Accepted! +1 Simulated Re 1 token added to your wallet.');
  };

  const issuedCount = covers.length;
  const returnedOrReceivedCount = covers.filter((c) => c.status === 'RECEIVED' || c.status === 'APPROVED').length;
  const openAlertsCount = alerts.filter((a) => a.status === 'OPEN').length;

  return (
    <div className="min-h-screen flex flex-col bg-emerald-50/40 text-slate-900">
      {/* Top Bar */}
      <header className="bg-emerald-900 text-white shadow-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-700 border border-emerald-500 flex items-center justify-center font-bold text-lg">
              ☣️
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-bold text-lg tracking-tight">BIOGUARD 360</h1>
                <span className="text-[10px] uppercase tracking-wider bg-emerald-700/80 border border-emerald-500 px-2 py-0.5 rounded-full">
                  PWA Prototype
                </span>
              </div>
              <p className="text-xs text-emerald-200">The waste carries its own warning.</p>
            </div>
          </div>

          {/* 5-Second Admin Switch + Language + Offline Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-emerald-800/90 border border-emerald-600 rounded-lg px-2.5 py-1.5">
              <span className="text-[11px] text-emerald-200 font-medium">Sector:</span>
              <select
                aria-label="Sector Profile"
                value={sector}
                onChange={(e) => handleSectorChange(e.target.value as SectorId)}
                className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
              >
                {Object.values(SECTOR_PROFILES).map((s) => (
                  <option key={s.id} value={s.id} className="text-slate-900">
                    {s.shortName}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 bg-emerald-800/90 border border-emerald-600 rounded-lg px-2.5 py-1.5">
              <Volume2 className="w-3.5 h-3.5 text-emerald-200" />
              <select
                aria-label="Language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
              >
                <option value="en" className="text-slate-900">English</option>
                <option value="hi" className="text-slate-900">हिन्दी (Hindi)</option>
                <option value="kn" className="text-slate-900">ಕನ್ನಡ (Kannada)</option>
                <option value="icon" className="text-slate-900">Icon-Only</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setOfflineMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border cursor-pointer transition ${
                offlineMode
                  ? 'bg-amber-500 text-slate-950 border-amber-300'
                  : 'bg-emerald-800 text-emerald-100 border-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {offlineMode ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
              {offlineMode ? 'Offline (Airplane Mode)' : 'Online'}
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="bg-emerald-950/60 border-t border-emerald-800">
          <div className="max-w-7xl mx-auto px-4 flex overflow-x-auto gap-1 py-1.5">
            {[
              { id: 'l1-source', label: 'L1: Source & QR', icon: QrCode },
              { id: 'l2-handler', label: 'L2: Handler Warning', icon: ShieldAlert },
              { id: 'l3-supervisor', label: 'L3: Supervisor', icon: ShieldCheck },
              { id: 'l4-endgate', label: 'L4: End Gate', icon: CheckCircle2 },
              { id: 'l5-community', label: 'L5: Community', icon: Coins },
              { id: 'register', label: `Register & Alerts (${openAlertsCount})`, icon: Users },
              { id: 'insights', label: 'Insights & Sim', icon: BarChart3 },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as TabId)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition ${
                    active
                      ? 'bg-white text-emerald-900 shadow-sm'
                      : 'text-emerald-100 hover:bg-emerald-800/70'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 space-y-6">
        {/* Sector Context Banner */}
        <div className="bg-white border border-emerald-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2.5 text-sm">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs">
              {currentSector.contextId}
            </span>
            <span className="font-semibold text-slate-800">{currentSector.name}</span>
            <span className="text-slate-400">•</span>
            <span className="text-xs text-slate-600">
              Issuer: <strong>{currentSector.issuerRole}</strong> → End Point:{' '}
              <strong>{currentSector.endPoint}</strong>
            </span>
          </div>
          {offlineMode && (
            <span className="text-xs font-semibold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-lg">
              Offline Queue Active — Events saved locally on device
            </span>
          )}
        </div>

        {/* L1: SOURCE LAYER */}
        {activeTab === 'l1-source' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              {/* Sharps Guard Red Screen */}
              {isSharpsDetected && (
                <div className="bg-red-600 text-white rounded-xl p-4 shadow-md border-2 border-red-800 flex items-start gap-3 animate-pulse">
                  <ShieldAlert className="w-7 h-7 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-base uppercase tracking-wide">
                      SHARPS GUARD ACTIVE — RED ALERT
                    </div>
                    <p className="text-sm text-red-100 mt-0.5">
                      {language === 'icon'
                        ? '💉🧤⚠️ DO NOT PRESS OR COMPRESS'
                        : HAZARD_CLASSES.sharps.warning[language]}
                    </p>
                  </div>
                </div>
              )}

              {/* Wrong-Bin Alarm */}
              {wrongBinAlarm && (
                <div className="bg-red-900 text-white rounded-xl p-4 border-2 border-red-400 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <AlertTriangle className="w-6 h-6 text-amber-300 shrink-0" />
                    <div>
                      <div className="font-bold text-sm">WRONG-BIN ALARM TRIGGERED!</div>
                      <div className="text-xs text-red-100">
                        Sharps cannot be placed in a non-sharps bin. Event logged & alert raised.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWrongBinAlarm(false)}
                    className="text-xs bg-white text-red-900 font-bold px-3 py-1.5 rounded-lg cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <div className="bg-white border border-emerald-200 rounded-xl p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-slate-900 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-emerald-700" />
                    L1: Item Recognition & Cover Issue
                  </h2>
                  <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-medium">
                    On-Device Rules Engine v1.0
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Issuer Name
                    </label>
                    <input
                      type="text"
                      value={issuerName}
                      onChange={(e) => setIssuerName(e.target.value)}
                      className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Site / Ward / Counter
                    </label>
                    <input
                      type="text"
                      value={siteName}
                      onChange={(e) => setSiteName(e.target.value)}
                      className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-2">
                    Select Detected / Disposed Item ({currentSector.shortName} Pack)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {currentSector.items.map((item) => {
                      const active = item.id === selectedItem.id;
                      const meta = HAZARD_CLASSES[item.hazardClass];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectItem(item)}
                          className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                            active
                              ? 'border-emerald-700 bg-emerald-50 ring-2 ring-emerald-600/30'
                              : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-xs text-slate-900">{item.name}</span>
                            <span className="text-base">{meta.icon}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-1">
                            Confidence: {(item.confidence * 100).toFixed(0)}% • {meta.label}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Explainable Rules Box */}
                <div
                  className="p-3.5 rounded-xl border"
                  style={{
                    backgroundColor: isLowConfidence ? '#fffbeb' : HAZARD_CLASSES[selectedItem.hazardClass].bgHex,
                    borderColor: isLowConfidence ? '#f59e0b' : HAZARD_CLASSES[selectedItem.hazardClass].borderHex,
                  }}
                >
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {isLowConfidence
                      ? '⚠️ Confidence Gate: UNSURE (Human Escalation Required)'
                      : `Explainable Rule -> ${HAZARD_CLASSES[selectedItem.hazardClass].label}`}
                  </div>
                  <p className="text-sm text-slate-800 mt-1">{selectedItem.reason}</p>
                </div>

                {/* Bin Selection (to test Wrong-Bin Alarm) */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Select Target Bin / Cover (Test Wrong-Bin Alarm by picking General for a Syringe)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {(['sharps', 'infectious', 'glass', 'chemical', 'general'] as HazardClassId[]).map(
                      (hc) => (
                        <button
                          key={hc}
                          type="button"
                          onClick={() => setSelectedBinClass(hc)}
                          className={`text-xs px-3 py-1.5 rounded-lg border font-medium cursor-pointer ${
                            selectedBinClass === hc
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {HAZARD_CLASSES[hc].icon} {HAZARD_CLASSES[hc].label}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleIssueCover}
                  className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow-sm cursor-pointer"
                >
                  Confirm & Issue Cover + Generate QR
                </button>
              </div>
            </div>

            {/* Generated QR Output */}
            <div className="lg:col-span-5">
              {lastIssuedCover ? (
                <QRCodeCard
                  value={`BG360:COVER:${lastIssuedCover.coverId}:${lastIssuedCover.hazardClass}:${lastIssuedCover.contextId}`}
                  title={`Cover ${lastIssuedCover.coverId}`}
                  subtitle={`${HAZARD_CLASSES[lastIssuedCover.hazardClass].icon} ${
                    HAZARD_CLASSES[lastIssuedCover.hazardClass].label
                  } • ${lastIssuedCover.site}`}
                  badgeText={
                    lastIssuedCover.status === 'ON_HOLD' ? 'ON HOLD (UNSURE)' : 'SOURCE COVER QR'
                  }
                  badgeColor={lastIssuedCover.status === 'ON_HOLD' ? 'amber' : 'emerald'}
                  size={190}
                />
              ) : null}
            </div>
          </div>
        )}

        {/* L2: HANDLER WARNING */}
        {activeTab === 'l2-handler' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5">
              <QRScannerBox
                label="Scan Source Cover QR"
                onScan={handleHandlerScan}
                quickOptions={covers.slice(0, 4).map((c) => ({
                  label: `${HAZARD_CLASSES[c.hazardClass].icon} ${c.coverId} (${c.hazardClass})`,
                  payload: `BG360:COVER:${c.coverId}:${c.hazardClass}:${c.contextId}`,
                  variant: c.hazardClass === 'sharps' ? 'danger' : 'default',
                }))}
              />
            </div>

            <div className="lg:col-span-7">
              {scannedCover ? (
                <div
                  className="rounded-2xl p-6 border-2 shadow-md space-y-4"
                  style={{
                    backgroundColor: HAZARD_CLASSES[scannedCover.hazardClass].bgHex,
                    borderColor: HAZARD_CLASSES[scannedCover.hazardClass].borderHex,
                    color: HAZARD_CLASSES[scannedCover.hazardClass].textHex,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-4xl">{HAZARD_CLASSES[scannedCover.hazardClass].icon}</span>
                    <span className="text-xs font-bold uppercase px-3 py-1 rounded-full bg-white/80 border border-current">
                      {scannedCover.coverId}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-2xl font-extrabold">
                      {HAZARD_CLASSES[scannedCover.hazardClass].label}
                    </h2>
                    <p className="text-base font-semibold mt-2">
                      {language === 'icon'
                        ? '🧤 ⚠️ 🚫'
                        : HAZARD_CLASSES[scannedCover.hazardClass].warning[language]}
                    </p>
                  </div>

                  <div className="text-xs bg-white/70 rounded-xl p-3 space-y-1 text-slate-800">
                    <div>
                      <strong>Item:</strong> {scannedCover.item}
                    </div>
                    <div>
                      <strong>Issued By:</strong> {scannedCover.issuerName} • {scannedCover.site} at{' '}
                      {scannedCover.createdAt}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleAcknowledgeWarning}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-sm cursor-pointer"
                    >
                      Understood (Log Acknowledgement)
                    </button>
                    <button
                      type="button"
                      onClick={handleReportHiddenHazard}
                      className="py-2.5 px-4 rounded-xl bg-red-700 hover:bg-red-800 text-white font-bold text-sm cursor-pointer"
                    >
                      Report Hidden Hazard
                    </button>
                  </div>

                  {handlerMessage && (
                    <div className="text-xs font-semibold bg-white text-emerald-900 p-2.5 rounded-lg border border-emerald-300">
                      {handlerMessage}
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white border border-emerald-200 rounded-xl p-8 text-center text-slate-500 text-sm">
                  Scan a Cover QR on the left to view the full-screen handler warning in{' '}
                  <strong>{language.toUpperCase()}</strong>.
                </div>
              )}
            </div>
          </div>
        )}

        {/* L3: SUPERVISOR REVIEW */}
        {activeTab === 'l3-supervisor' && (
          <div className="space-y-4">
            <div className="bg-white border border-emerald-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-slate-900">L3: Supervisor Approval & Send-Back</h2>
                <p className="text-xs text-slate-500">
                  Approving generates a unique Approval QR. Sending back revokes any prior Approval QR.
                </p>
              </div>
              <input
                type="text"
                value={sendBackReason}
                onChange={(e) => setSendBackReason(e.target.value)}
                placeholder="Send-back reason..."
                className="text-xs px-3 py-2 rounded-lg border border-slate-300 w-64"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {covers.map((c) => (
                <div
                  key={c.coverId}
                  className="bg-white border border-emerald-200 rounded-xl p-4 shadow-sm flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-slate-900">{c.coverId}</span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          c.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : c.status === 'SENT_BACK'
                            ? 'bg-red-100 text-red-800'
                            : c.status === 'RECEIVED'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      {HAZARD_CLASSES[c.hazardClass].icon} {c.item} • {c.site}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Loops: {c.loopCount} {c.sendBackReason ? `• Reason: ${c.sendBackReason}` : ''}
                    </div>
                  </div>

                  {c.approvalStatus === 'ACTIVE' && c.approvalToken && (
                    <QRCodeCard
                      value={`BG360:APPROVAL:${c.coverId}:${c.approvalToken}`}
                      title={`Approval QR (${c.coverId})`}
                      badgeText="VALID APPROVAL QR"
                      badgeColor="emerald"
                      size={128}
                    />
                  )}

                  {c.approvalStatus === 'REVOKED' && (
                    <div className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-lg p-2 text-center">
                      APPROVAL QR REVOKED
                    </div>
                  )}

                  {c.status !== 'RECEIVED' && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleApproveCover(c.coverId)}
                        className="flex-1 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        Approve & Issue QR
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendBackCover(c.coverId)}
                        className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-800 border border-red-200 text-xs font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Send Back
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* L4: END GATE */}
        {activeTab === 'l4-endgate' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6">
              <QRScannerBox
                label="L4: Final Handover QR Gate"
                onScan={handleEndGateScan}
                quickOptions={[
                  ...covers
                    .filter((c) => c.approvalToken)
                    .map((c) => ({
                      label: `${c.coverId} (${c.approvalStatus})`,
                      payload: `BG360:APPROVAL:${c.coverId}:${c.approvalToken}`,
                      variant: (c.approvalStatus === 'ACTIVE' ? 'default' : 'danger') as 'default' | 'danger',
                    })),
                  { label: 'No QR on Container', payload: 'NO_QR', variant: 'danger' },
                  { label: 'Fake / Unknown QR', payload: 'BG360:FAKE:9999', variant: 'warning' },
                ]}
              />
            </div>

            <div className="lg:col-span-6">
              {gateResult ? (
                <div
                  className={`rounded-2xl p-6 border-2 shadow-md space-y-3 ${
                    gateResult.status === 'ACCEPTED'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                      : 'bg-red-50 border-red-500 text-red-950'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {gateResult.status === 'ACCEPTED' ? (
                      <CheckCircle2 className="w-7 h-7 text-emerald-700" />
                    ) : (
                      <XCircle className="w-7 h-7 text-red-700" />
                    )}
                    <h3 className="text-lg font-extrabold">{gateResult.title}</h3>
                  </div>
                  <p className="text-sm">{gateResult.detail}</p>
                  {gateResult.status === 'ACCEPTED' && gateResult.cover && (
                    <div className="bg-white rounded-xl p-3 border border-emerald-200 text-xs space-y-1">
                      <div className="font-bold text-emerald-800 flex items-center gap-1">
                        <FileText className="w-3.5 h-3.5" /> Digital Handover Manifest
                      </div>
                      <div>Container: {gateResult.cover.coverId}</div>
                      <div>Hazard Class: {HAZARD_CLASSES[gateResult.cover.hazardClass].label}</div>
                      <div>Supervisor: Anitha (Demo Supervisor)</div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white border border-emerald-200 rounded-xl p-8 text-center text-slate-500 text-sm">
                  Scan an Approval QR at the End Gate. Unapproved, revoked, or missing QRs are strictly rejected.
                </div>
              )}
            </div>
          </div>
        )}

        {/* L5: COMMUNITY INCENTIVE */}
        {activeTab === 'l5-community' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-emerald-200 rounded-xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-slate-900">L5: Community Return Point</h2>
                <span className="text-[11px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-bold">
                  100% SIMULATED TOKENS
                </span>
              </div>
              <p className="text-xs text-slate-600">
                Return clean covers or non-medical plastic bottles to earn simulated Re 1 tokens. Medicine vials
                and IV bottles are refused and flagged as hazardous waste.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleCommunityReturn('clean_bottle')}
                  className="px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                >
                  + Return Clean Plastic Bottle
                </button>
                <button
                  type="button"
                  onClick={() => handleCommunityReturn('clean_cover')}
                  className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  + Return Marked Cover
                </button>
                <button
                  type="button"
                  onClick={() => handleCommunityReturn('medical_vial')}
                  className="px-3 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Test: Medicine Vial / IV Bottle
                </button>
              </div>
              {communityMsg && (
                <div className="text-xs font-semibold p-3 rounded-lg bg-slate-100 text-slate-800">
                  {communityMsg}
                </div>
              )}
            </div>

            <div className="bg-white border border-emerald-200 rounded-xl p-5 shadow-sm space-y-4">
              <h3 className="font-bold text-slate-900">Simulated Digital Wallet</h3>
              <div className="text-3xl font-extrabold text-emerald-700">₹ {tokens} (Simulated)</div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (tokens > 0) {
                      setTokens(0);
                      setCommunityMsg('Donated to Sanitation Worker PPE Fund (Simulated).');
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                >
                  Donate to PPE Fund
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (tokens > 0) {
                      setTokens(0);
                      setCommunityMsg('Simulated withdrawal recorded.');
                    }
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Withdraw
                </button>
              </div>
            </div>
          </div>
        )}

        {/* REGISTER & ALERTS */}
        {activeTab === 'register' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-sm space-y-3">
                <h2 className="font-bold text-slate-900 text-sm">Supervisor Directory (Demo Data)</h2>
                {SUPERVISORS.map((sup) => (
                  <div key={sup.id} className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-100 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-slate-900">{sup.name}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900">
                        {sup.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {sup.level} • {sup.site}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Team ({sup.teamMembers.length}): {sup.teamMembers.join(', ')}
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-red-200 rounded-xl p-4 shadow-sm space-y-2">
                <h2 className="font-bold text-red-900 text-sm">Active Alerts ({alerts.length})</h2>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {alerts.map((a) => (
                    <div key={a.id} className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs">
                      <div className="flex justify-between font-bold text-red-900">
                        <span>{a.type}</span>
                        <span>{a.time}</span>
                      </div>
                      <p className="text-red-800 mt-0.5">{a.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-emerald-200 rounded-xl p-4 shadow-sm space-y-3">
              <h2 className="font-bold text-slate-900 text-sm">Live Append-Only Activity Feed</h2>
              <div className="space-y-2 max-h-[460px] overflow-y-auto">
                {events.map((ev) => (
                  <div
                    key={ev.eventId}
                    className="p-2.5 rounded-lg border border-slate-200 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900">{ev.timestamp}</span>{' '}
                      <span className="font-semibold text-emerald-800">{ev.personName}</span> — {ev.action}
                      {ev.offlineQueued && (
                        <span className="ml-2 text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
                          OFFLINE QUEUED
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        ev.result === 'OK'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {ev.result}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* INSIGHTS & SIMULATION CONSOLE */}
        {activeTab === 'insights' && (
          <div className="space-y-6">
            {/* Simulation Console */}
            <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-md space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cpu className="w-5 h-5 text-emerald-400" />
                  <h2 className="font-bold text-base">Virtual Sensor & Hardware Console</h2>
                </div>
                <span className="text-xs font-extrabold uppercase tracking-wider bg-amber-400 text-slate-950 px-3 py-1 rounded-full">
                  100% SIMULATED — Hardware on Roadmap
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-slate-800 rounded-xl p-4 space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Ultrasonic Fill Level</span>
                    <span className="font-bold text-emerald-400">{simFillLevel}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={simFillLevel}
                    onChange={(e) => setSimFillLevel(Number(e.target.value))}
                    className="w-full"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSimFillLevel(92);
                      raiseAlert(
                        'SIMULATED_BIN_FULL',
                        'HIGH',
                        'SIM-BIN-01',
                        'Simulated ultrasonic sensor reached 92% fill level.'
                      );
                    }}
                    className="text-xs bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold px-3 py-1.5 rounded-lg w-full cursor-pointer"
                  >
                    Trigger 90%+ Bin Full Alert
                  </button>
                </div>

                <div className="bg-slate-800 rounded-xl p-4 space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Load Cell Weight</span>
                    <span className="font-bold text-emerald-400">{simWeightKg.toFixed(1)} kg</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={25}
                    step={0.5}
                    value={simWeightKg}
                    onChange={(e) => setSimWeightKg(Number(e.target.value))}
                    className="w-full"
                  />
                  <div className="text-[11px] text-slate-400">Simulated ESP32 + HX711 Load Cell</div>
                </div>

                <div className="bg-slate-800 rounded-xl p-4 flex flex-col justify-between">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">Device Status</span>
                    <span className={`font-bold ${simDeviceOnline ? 'text-emerald-400' : 'text-red-400'}`}>
                      {simDeviceOnline ? 'ONLINE (SIM)' : 'OFFLINE (SIM)'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSimDeviceOnline((v) => !v)}
                    className="text-xs bg-slate-700 hover:bg-slate-600 text-white font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
                  >
                    Toggle Simulated Device
                  </button>
                </div>
              </div>
            </div>

            {/* Leak Metric & Confusion Matrix */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 bg-white border border-emerald-200 rounded-xl p-5 shadow-sm space-y-3">
                <h3 className="font-bold text-slate-900 text-sm">Leak Metric (Demo + Live)</h3>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-100">
                    <div className="text-xs text-slate-500">Covers Issued</div>
                    <div className="text-2xl font-extrabold text-emerald-800">{issuedCount}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-blue-50 border border-blue-100">
                    <div className="text-xs text-slate-500">Approved / Received</div>
                    <div className="text-2xl font-extrabold text-blue-800">{returnedOrReceivedCount}</div>
                  </div>
                </div>
                <div className="text-xs text-slate-600">
                  Missed-Sharp Rate: <strong className="text-emerald-700">0.0% (0 / 12)</strong>
                </div>
                <div className="text-xs text-slate-600">
                  Unsure-to-Escalate Rate: <strong>7.1% (3 / 42)</strong>
                </div>
              </div>

              <div className="lg:col-span-8 bg-white border border-emerald-200 rounded-xl p-5 shadow-sm space-y-3 overflow-x-auto">
                <h3 className="font-bold text-slate-900 text-sm">
                  Test Set Confusion Matrix Summary (42 Items — Demo Benchmark)
                </h3>
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3">Hazard Class</th>
                      <th className="py-2 px-3">Tested</th>
                      <th className="py-2 px-3">Correct</th>
                      <th className="py-2 px-3">Missed</th>
                      <th className="py-2 pl-3">Unsure (Escalated)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {CONFUSION_MATRIX_DATA.map((row) => (
                      <tr key={row.className} className="border-b border-slate-100">
                        <td className="py-2 pr-3 font-medium text-slate-800">{row.className}</td>
                        <td className="py-2 px-3">{row.tested}</td>
                        <td className="py-2 px-3 text-emerald-700 font-bold">{row.correct}</td>
                        <td className="py-2 px-3 text-red-600 font-bold">{row.missed}</td>
                        <td className="py-2 pl-3 text-amber-700">{row.unsure}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
