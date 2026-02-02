
import React, { useState, useEffect } from 'react';
import { TakwimEvent, ProgramActivity } from './types';
import { fetchTakwim, fetchPrograms } from './services/csvService';
import { TAKWIM_CSV_URL, PROGRAMS_CSV_URL } from './constants';
import DashboardHeader from './components/DashboardHeader';
import QuickAccess from './components/QuickAccess';
import TakwimCard from './components/TakwimCard';
import ProgramsTable from './components/ProgramsTable';
import AIInsights from './components/AIInsights';
import PPPMTeras from './components/PPPMTeras';
import PanitiaStatus from './components/PanitiaStatus';

const App: React.FC = () => {
  const [takwimEvents, setTakwimEvents] = useState<TakwimEvent[]>([]);
  const [programs, setPrograms] = useState<ProgramActivity[]>([]);
  const [loadingTakwim, setLoadingTakwim] = useState(true);
  const [loadingPrograms, setLoadingPrograms] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      try {
        const takwimData = await fetchTakwim(TAKWIM_CSV_URL);
        setTakwimEvents(takwimData);
        setLoadingTakwim(false);

        const programsData = await fetchPrograms(PROGRAMS_CSV_URL);
        setPrograms(programsData);
        setLoadingPrograms(false);
      } catch (error) {
        console.error("Data load failed:", error);
        setLoadingTakwim(false);
        setLoadingPrograms(false);
      }
    };
    loadData();
  }, []);

  return (
    <div className="min-h-screen pb-20 p-4 md:p-8 max-w-[1600px] mx-auto animate-fade-in">
      <DashboardHeader />
      
      <main className="space-y-10">
        {/* Navigation Section */}
        <section>
          <QuickAccess />
        </section>

        {/* Intelligence Section */}
        <section className="w-full">
          <AIInsights events={takwimEvents} loading={loadingTakwim} />
        </section>

        {/* Core Information Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Takwim - 8/12 Width on Desktop */}
          <div className="lg:col-span-8 flex flex-col">
            <TakwimCard events={takwimEvents} loading={loadingTakwim} />
          </div>
          
          {/* Teras PPPM - 4/12 Width on Desktop */}
          <div className="lg:col-span-4 flex flex-col">
            <PPPMTeras />
          </div>
        </div>

        {/* Panitia Section */}
        <section className="w-full">
          <PanitiaStatus />
        </section>

        {/* Comprehensive Data Table Section */}
        <section className="w-full">
          <ProgramsTable programs={programs} loading={loadingPrograms} />
        </section>

        {/* Interactive Resource Section */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="group bg-white/80 backdrop-blur-md p-10 rounded-[2.5rem] border border-slate-200 shadow-sm hover:shadow-xl hover:bg-white transition-all duration-500 flex flex-col items-center text-center">
             <div className="w-20 h-20 bg-blue-50 rounded-[2rem] flex items-center justify-center text-blue-600 mb-6 group-hover:bg-blue-600 group-hover:text-white transition-all duration-500 shadow-inner">
                <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                </svg>
             </div>
             <h3 className="text-2xl font-black text-slate-800 mb-3 tracking-tight">Buku Pengurusan</h3>
             <p className="text-slate-500 mb-8 text-sm max-w-xs">Akses semua manual, panduan kurikulum, dan ketetapan sekolah bagi sesi 2026.</p>
             <button className="bg-slate-900 hover:bg-blue-600 text-white font-bold py-4 px-10 rounded-2xl transition-all duration-300 shadow-xl shadow-slate-900/10 active:scale-95">
               Muat Turun Dokumen
             </button>
          </div>

          <div id="carta-organisasi" className="group bg-white/80 backdrop-blur-md p-10 rounded-[2.5rem] border border-slate-200 shadow-sm hover:shadow-xl hover:bg-white transition-all duration-500 flex flex-col items-center text-center">
             <div className="w-20 h-20 bg-slate-100 rounded-[2rem] flex items-center justify-center text-slate-600 mb-6 group-hover:bg-indigo-600 group-hover:text-white transition-all duration-500 shadow-inner">
                <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
             </div>
             <h3 className="text-2xl font-black text-slate-800 mb-3 tracking-tight">Carta Organisasi</h3>
             <p className="text-slate-500 mb-8 text-sm max-w-xs">Paparan interaktif struktur jawatankuasa dan profil kepimpinan unit kurikulum.</p>
             <button className="bg-slate-900 hover:bg-indigo-600 text-white font-bold py-4 px-10 rounded-2xl transition-all duration-300 shadow-xl shadow-slate-900/10 active:scale-95">
               Lihat Carta Penuh
             </button>
          </div>
        </div>
      </main>

      <footer className="mt-24 pt-10 border-t border-slate-200">
        <div className="flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex flex-col items-center md:items-start">
             <p className="text-slate-500 text-sm font-medium">© 2026 Unit Kurikulum SK Pekan Tenom</p>
             <p className="text-slate-400 text-[10px] uppercase tracking-[0.3em] mt-1 font-bold">Smart Management System 4.0</p>
          </div>
          <div className="flex items-center gap-8">
              <div className="flex gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-blue-500"></div>
                  <div className="w-1.5 h-1.5 rounded-full bg-red-500"></div>
                  <div className="w-1.5 h-1.5 rounded-full bg-yellow-400"></div>
              </div>
              <p className="text-slate-300 text-xs font-bold tracking-widest italic">#inspirasicemerlang</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
