import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { TakwimEvent, ProgramActivity, DashboardView, TeacherRecord, PBDRecord, AdminSession, DataSyncStatus } from './types';
import { fetchTakwimWithStatus, fetchProgramsWithStatus, fetchFolderImages, fetchTeachers, fetchPBD } from './services/csvService';
import { formatKLTimestamp } from './services/internalIntelligenceEngine';
import { evaluateAdminAccess, isAdminUrlActive } from './services/adminAuthService';
import { TAKWIM_CSV_URL, PROGRAMS_CSV_URL, FOLDER_IMAGES_CSV_URL, TEACHERS_CSV_URL, PBD_2025_CSV_URL } from './constants';
import DashboardHeader from './components/DashboardHeader';
import QuickAccess from './components/QuickAccess';
import TakwimCard from './components/TakwimCard';
import ProgramsTable from './components/ProgramsTable';
import AIInsights from './components/AIInsights';
import PPPMTeras from './components/PPPMTeras';
import Announcements from './components/Announcements';
import TeacherPortals from './components/TeacherPortals';
import ActivityGallery from './components/ActivityGallery';
import AIConsultant from './components/AIConsultant';
import StatCards from './components/StatCards';
import CartaOrganisasi from './components/CartaOrganisasi';
import EOPRKurikulum from './components/EOPRKurikulum';
import PanitiaPage from './components/PanitiaPage';
import TakwimPage from './components/TakwimPage';
import BukuPengurusan from './components/BukuPengurusan';
import SenaraiGuru from './components/SenaraiGuru';
import Mukadimah from './components/Mukadimah';
import PBD2025Page from './components/PBD2025Page';
import RPMKurikulumPage from './components/RPMKurikulumPage';
import AdminLogin from './components/admin/AdminLogin';
import AdminControlCenter from './components/admin/AdminControlCenter';

const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<DashboardView>(() => (isAdminUrlActive() ? 'admin' : 'dashboard'));
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const [takwimEvents, setTakwimEvents] = useState<TakwimEvent[]>([]);
  const [programs, setPrograms] = useState<ProgramActivity[]>([]);
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [pbd2025Data, setPbd2025Data] = useState<PBDRecord[]>([]);
  const [folderImages, setFolderImages] = useState<{url: string, name: string, dateStr?: string}[]>([]);
  const [loading, setLoading] = useState(true);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [dataStatus, setDataStatus] = useState<DataSyncStatus>('live');
  const [lastDataUpdatedKL, setLastDataUpdatedKL] = useState<string | null>(null);
  const [dataErrorMessage, setDataErrorMessage] = useState<string | undefined>(undefined);

  const loadData = useCallback(async () => {
    setLoading(true);
    const CACHE_KEY = 'skpt_hybrid_curriculum_cache_v2';
    try {
      const [takwimRes, programsRes, imagesData, teachersData, pbdData] = await Promise.all([
        fetchTakwimWithStatus(TAKWIM_CSV_URL),
        fetchProgramsWithStatus(PROGRAMS_CSV_URL),
        fetchFolderImages(FOLDER_IMAGES_CSV_URL),
        fetchTeachers(TEACHERS_CSV_URL),
        fetchPBD(PBD_2025_CSV_URL)
      ]);

      const nowKL = formatKLTimestamp(new Date());

      if (takwimRes.ok && programsRes.ok) {
        setTakwimEvents(takwimRes.data);
        setPrograms(programsRes.data);
        setDataStatus('live');
        setLastDataUpdatedKL(nowKL);
        setDataErrorMessage(undefined);

        try {
          if (typeof window !== 'undefined' && window.localStorage) {
            window.localStorage.setItem(
              CACHE_KEY,
              JSON.stringify({
                updatedAtKL: nowKL,
                takwim: takwimRes.data.map((e) => ({ ...e, date: e.date.toISOString() })),
                programs: programsRes.data.map((p) => ({ ...p, date: p.date.toISOString() })),
              })
            );
          }
        } catch {
          // ignore localStorage quota errors
        }
      } else {
        let restoredFromCache = false;
        try {
          if (typeof window !== 'undefined' && window.localStorage) {
            const rawCache = window.localStorage.getItem(CACHE_KEY);
            if (rawCache) {
              const parsed = JSON.parse(rawCache);
              const cachedTakwim: TakwimEvent[] = Array.isArray(parsed.takwim)
                ? parsed.takwim.map((e: any) => ({ ...e, date: new Date(e.date) }))
                : [];
              const cachedPrograms: ProgramActivity[] = Array.isArray(parsed.programs)
                ? parsed.programs.map((p: any) => ({ ...p, date: new Date(p.date) }))
                : [];

              setTakwimEvents(takwimRes.ok ? takwimRes.data : cachedTakwim);
              setPrograms(programsRes.ok ? programsRes.data : cachedPrograms);
              setDataStatus('cached-stale');
              setLastDataUpdatedKL(parsed.updatedAtKL || nowKL);
              setDataErrorMessage(takwimRes.errorMessage || programsRes.errorMessage);
              restoredFromCache = true;
            }
          }
        } catch {
          restoredFromCache = false;
        }

        if (!restoredFromCache) {
          setTakwimEvents(takwimRes.data);
          setPrograms(programsRes.data);
          setDataStatus('error');
          setLastDataUpdatedKL(null);
          setDataErrorMessage(takwimRes.errorMessage || programsRes.errorMessage || 'Gagal memuatkan data Google Sheets.');
        }
      }

      setFolderImages(imagesData);
      setTeachers(teachersData);
      setPbd2025Data(pbdData);
      setLoading(false);
    } catch (error) {
      console.error("Data load failed:", error);
      setDataStatus('error');
      setDataErrorMessage(error instanceof Error ? error.message : 'Ralat sambungan rangkaian.');
      setLoading(false);
    }
  }, []);

  const refreshGallery = useCallback(async (silent = false) => {
    if (!silent) setGalleryLoading(true);
    try {
      const imagesData = await fetchFolderImages(FOLDER_IMAGES_CSV_URL);
      if (imagesData.length > 0) {
        setFolderImages((prev) => {
          const prevSig = prev.map((img) => `${img.url}|${img.dateStr || ''}|${img.name}`).join('\n');
          const nextSig = imagesData.map((img) => `${img.url}|${img.dateStr || ''}|${img.name}`).join('\n');
          return prevSig === nextSig ? prev : imagesData;
        });
      }
    } catch (error) {
      console.error("Gallery refresh failed:", error);
    } finally {
      if (!silent) setGalleryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Semakan automatik Sorotan Berita setiap 5 minit ketika portal dibuka
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      refreshGallery(true);
    }, 5 * 60 * 1000);
    return () => window.clearInterval(intervalId);
  }, [refreshGallery]);

  const navigateToView = useCallback((view: DashboardView) => {
    setCurrentView(view);
    if (typeof window !== 'undefined') {
      if (view === 'admin') {
        if (!isAdminUrlActive()) {
          window.location.hash = 'admin';
        }
      } else if (isAdminUrlActive()) {
        const cleanUrl = window.location.pathname.toLowerCase().startsWith('/admin') ? '/' : `${window.location.pathname}${window.location.search}`;
        window.history.pushState(null, '', cleanUrl);
      }
    }
  }, []);

  useEffect(() => {
    const handleRouteChange = () => {
      if (isAdminUrlActive()) {
        setCurrentView('admin');
      } else {
        setCurrentView((prev) => (prev === 'admin' ? 'dashboard' : prev));
      }
    };
    window.addEventListener('hashchange', handleRouteChange);
    window.addEventListener('popstate', handleRouteChange);
    return () => {
      window.removeEventListener('hashchange', handleRouteChange);
      window.removeEventListener('popstate', handleRouteChange);
    };
  }, []);

  const globalStats = useMemo(() => {
    const totalEvents = takwimEvents.length;
    const now = new Date();
    const currentMonthEvents = takwimEvents.filter(e => e.date.getMonth() === now.getMonth() && e.date.getFullYear() === now.getFullYear()).length;
    const uniqueUnits = new Set(takwimEvents.map(e => e.unit)).size;
    const upcomingEvents = takwimEvents.filter(e => e.date >= now).length;

    return [
      { label: 'Aktiviti Kurikulum', value: totalEvents.toLocaleString(), grow: 'Total', desc: 'Program Terjadual Unit Kurikulum 2026', color: 'from-slate-600 to-slate-800' },
      { label: 'Fokus Bulan Ini', value: currentMonthEvents.toString(), grow: 'Semasa', desc: `Aktiviti Kurikulum Bulan Ini`, color: 'from-blue-600 to-blue-800' },
      { label: 'Unit / Panitia', value: uniqueUnits.toString(), grow: 'Aktif', desc: `Unit Terlibat Dalam Kurikulum`, color: 'from-emerald-600 to-emerald-800' },
      { label: 'Program Mendatang', value: upcomingEvents.toString(), grow: 'Next', desc: `Baki Aktiviti Perlu Dilaksana`, color: 'from-purple-600 to-purple-800' },
    ];
  }, [takwimEvents]);

  const adminAccess = evaluateAdminAccess(adminSession);

  if (currentView === 'admin') {
    if (adminAccess.allowed && adminSession) {
      return (
        <AdminControlCenter
          session={adminSession}
          teachers={teachers}
          pbdData={pbd2025Data}
          takwimEvents={takwimEvents}
          programs={programs}
          folderImages={folderImages}
          onBackToPublic={() => navigateToView('dashboard')}
          onLogout={() => {
            setAdminSession(null);
            navigateToView('dashboard');
          }}
          onSessionExpired={() => setAdminSession(null)}
        />
      );
    }

    return (
      <AdminLogin
        currentSession={adminSession}
        onLoginSuccess={(session) => setAdminSession(session)}
        onSessionRejected={(session) => setAdminSession(session)}
        onBackToPublic={() => navigateToView('dashboard')}
      />
    );
  }

  return (
    <div className="min-h-screen pb-20 p-4 md:p-8 max-w-[1600px] mx-auto animate-fade-in">
      <DashboardHeader />
      
      <main className="space-y-12">
        {/* QuickAccess and other views... */}
        <section>
           <QuickAccess onNavigate={(view) => setCurrentView(view)} currentView={currentView} />
           {currentView === 'dashboard' && <div className="mt-7 lg:mt-8"><Announcements events={takwimEvents} loading={loading} /></div>}
        </section>

        {currentView === 'dashboard' ? (
          <>
            <section className="animate-fade-in" style={{ animationDelay: '0.05s' }}><Mukadimah /></section>
            <section className="animate-fade-in" style={{ animationDelay: '0.1s' }}><StatCards stats={globalStats} /></section>
            <section className="animate-fade-in" style={{ animationDelay: '0.2s' }}><ActivityGallery folderImages={folderImages} loading={loading || galleryLoading} onRefresh={() => refreshGallery(false)} /></section>
            <section className="animate-fade-in" style={{ animationDelay: '0.25s' }}>
              <AIInsights
                events={takwimEvents}
                programs={programs}
                loading={loading}
                dataStatus={dataStatus}
                lastDataUpdatedKL={lastDataUpdatedKL}
                dataErrorMessage={dataErrorMessage}
              />
            </section>
            <section id="takwim-seksyen" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-8 flex flex-col"><TakwimCard events={takwimEvents} loading={loading} /></div>
              <div className="lg:col-span-4 flex flex-col"><PPPMTeras /></div>
            </section>
            <section className="w-full"><ProgramsTable programs={programs} loading={loading} /></section>
          </>
        ) : currentView === 'pbd2025' ? (
          <PBD2025Page data={pbd2025Data} loading={loading} onBack={() => setCurrentView('dashboard')} />
        ) : currentView === 'takwim' ? (
          <TakwimPage events={takwimEvents} loading={loading} onBack={() => setCurrentView('dashboard')} />
        ) : currentView === 'carta' ? (
          <CartaOrganisasi onBack={() => setCurrentView('dashboard')} />
        ) : currentView === 'panitia' ? (
          <PanitiaPage onBack={() => setCurrentView('dashboard')} />
        ) : currentView === 'buku' ? (
          <BukuPengurusan onBack={() => setCurrentView('dashboard')} />
        ) : currentView === 'guru' ? (
          <SenaraiGuru teachers={teachers} loading={loading} onBack={() => setCurrentView('dashboard')} />
        ) : currentView === 'rpm2035' ? (
          <RPMKurikulumPage
            onBack={() => setCurrentView('dashboard')}
            onNavigate={(view) => setCurrentView(view)}
            takwimEvents={takwimEvents}
            programs={programs}
            pbdData={pbd2025Data}
            teachers={teachers}
            loading={loading}
          />
        ) : (
          <EOPRKurikulum onBack={() => setCurrentView('dashboard')} folderImages={folderImages} />
        )}

        <section className="w-full pt-8 border-t border-slate-100"><TeacherPortals /></section>
      </main>

      <footer className="mt-20 pt-10 border-t border-slate-200 text-center">
         <p className="text-slate-500 text-[10px] font-black uppercase tracking-[0.4em]">UNIT KURIKULUM DIGITAL CORE 2026</p>
         <p className="text-slate-400 text-[8px] font-bold uppercase tracking-widest mt-2">Sistem Integrasi: UNIKUR SKPTEN</p>
         <div className="mt-4">
           <a
             href="#admin"
             onClick={(e) => {
               e.preventDefault();
               navigateToView('admin');
             }}
             className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-[#1E40AF] transition-colors"
           >
             Admin Control Center
           </a>
         </div>
      </footer>

      <AIConsultant />
    </div>
  );
};

export default App;
