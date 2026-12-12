import React, { useState, useEffect } from 'react';
import { Menu, X, Bell, User, Phone, Mail } from 'lucide-react';
import brandLogo from '../images/Icon/Neural_Knights.jpeg';

export default function GovtLayout({ children, role = 'CITIZEN', title = 'Dashboard', onNavigate, currentPath }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [routePath, setRoutePath] = useState(() => {
    if (currentPath) return currentPath;
    if (typeof window === 'undefined') return '/';
    return window.location.hash.replace(/^#/, '') || '/';
  });
  const location = { pathname: currentPath || routePath };

  const navigate = (path) => {
    setSidebarOpen(false);
    if (typeof onNavigate === 'function') {
      onNavigate(path);
      return;
    }
    if (typeof window !== 'undefined') {
      window.location.hash = path;
    }
  };

  useEffect(() => {
    // Scroll to top on navigation
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    if (typeof window === 'undefined' || onNavigate || currentPath) return undefined;
    const onHash = () => setRoutePath(window.location.hash.replace(/^#/, '') || '/');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [onNavigate, currentPath]);

  const getNotifications = () => {
    if (role === 'VET' || role === 'NGO') {
      return [
        { id: 1, title: 'Emergency MVU Requested', desc: 'Rajesh Kumar requested an urgent mobile vet unit.', time: 'Just now', unread: true },
        { id: 2, title: 'Lab Report Generated', desc: 'Sample LAB-7746 analysis is complete.', time: '2h ago', unread: false }
      ];
    }
    return [
      { id: 1, title: 'System Alert', desc: 'National Grid sync completed successfully.', time: '10m ago', unread: true },
      { id: 2, title: 'New Scheme Launched', desc: 'FMD Vaccination Phase 4 is now active.', time: '1d ago', unread: false }
    ];
  };

  const getNavItems = () => {
    if (role === 'ADMIN') {
      return [
        { name: 'National Overview', path: '/admin' },
        { name: 'Outbreak Maps', path: '/admin/maps' },
        { name: 'Resource Allocation', path: '/admin/resources' },
      ];
    } else if (role === 'NGO' || role === 'VET') {
      return [
        { name: 'Field Cases', path: '/ngo' },
        { name: 'Vaccination Log', path: '/ngo/vaccines' },
        { name: 'Lab Samples', path: '/ngo/labs' },
      ];
    } else {
      return [
        { name: 'My Dashboard', path: '/citizen' },
        { name: 'Report Disease', path: '/citizen' },
        { name: 'AI Vet Assistant', path: '/citizen' },
      ];
    }
  };

  return (
    <div className="h-screen overflow-hidden bg-slate-50 flex flex-col font-sans selection:bg-emerald-500/30">
      
      {/* --- OFFICIAL TOP BAR --- */}
      <div className="bg-[#003366] text-white text-[10px] sm:text-[11px] font-bold py-2 border-b border-blue-900 shadow-inner">
        <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-1 sm:gap-0">
          <div className="flex items-center gap-3">
            <span className="uppercase tracking-widest text-slate-300">Government of India</span>
            <span className="hidden sm:inline-block w-px h-3 bg-slate-600"></span>
            <span className="hidden sm:inline-block text-slate-300">Ministry of Fisheries, Animal Husbandry and Dairying</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5"><Phone size={12} className="text-emerald-400"/> Helpline: 1962</span>
            <span className="flex items-center gap-1.5"><Mail size={12} className="text-emerald-400"/> Contact Us</span>
          </div>
        </div>
      </div>

      {/* --- MAIN HEADER --- */}
      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-sm sticky top-0 z-40">
        <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 md:h-20 items-center">
            
            {/* Logo & Branding */}
            <div className="flex items-center gap-4">
              <button 
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="lg:hidden p-2 rounded-lg border border-slate-200 bg-white shadow-sm text-slate-700 hover:bg-slate-50 transition-colors focus:outline-none"
              >
                {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
              
              <div className="flex items-center gap-4 cursor-pointer" onClick={() => navigate(`/${role.toLowerCase()}`)}>
                <div className="relative shrink-0">
                  <div className="absolute inset-0 bg-emerald-500 rounded-xl blur opacity-20"></div>
                  <img src={brandLogo} alt="Logo" className="relative h-10 w-10 md:h-12 md:w-12 object-cover border border-slate-200 shadow-sm rounded-xl p-0.5 bg-white" />
                </div>
                <div className="flex flex-col justify-center border-l-2 border-emerald-500/40 pl-3 md:pl-4 overflow-hidden">
                  <h1 className="font-extrabold text-xl md:text-2xl leading-none tracking-tight text-[#003366] whitespace-nowrap">
                    PashuSahaya
                  </h1>
                  <span className="text-[9px] md:text-[10px] font-bold text-emerald-600 uppercase tracking-widest mt-1 whitespace-nowrap">
                    National Surveillance Grid
                  </span>
                </div>
              </div>
            </div>

            {/* Right Nav */}
            <div className="flex items-center gap-5">
              <div className="hidden md:flex flex-col text-right">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Active Session</span>
                <span className="text-sm font-bold text-slate-900">{role}</span>
              </div>
              <div className="flex items-center gap-4 pl-4 border-l border-slate-200">
                {/* --- NOTIFICATIONS DROPDOWN --- */}
                <div className="relative">
                  <button 
                    onClick={() => setShowNotifications(!showNotifications)}
                    className="text-slate-500 hover:text-emerald-600 transition-colors relative focus:outline-none p-1"
                  >
                    <Bell size={20} />
                    <span className="absolute top-0 right-0 h-2.5 w-2.5 rounded-full bg-red-600 border-2 border-white"></span>
                  </button>
                  
                  {showNotifications && (
                    <div className="absolute right-0 mt-3 w-80 bg-white rounded-md shadow-2xl border border-slate-200 z-50 overflow-hidden animate-in fade-in slide-in-from-top-2">
                      <div className="bg-[#1e293b] px-4 py-3 flex justify-between items-center">
                        <span className="text-xs font-bold text-white uppercase tracking-widest">Notifications</span>
                        <span className="text-[10px] font-medium text-emerald-400 bg-emerald-900/30 px-2 py-0.5 rounded">2 New</span>
                      </div>
                      <div className="divide-y divide-slate-100 max-h-[300px] overflow-y-auto">
                        {getNotifications().map(notif => (
                          <div key={notif.id} className={`p-4 hover:bg-slate-50 cursor-pointer transition-colors ${notif.unread ? 'bg-emerald-50/30' : ''}`}>
                            <div className="flex justify-between items-start mb-1">
                              <h4 className={`text-sm ${notif.unread ? 'font-bold text-slate-900' : 'font-medium text-slate-700'}`}>{notif.title}</h4>
                              <span className="text-[10px] font-bold text-slate-400 shrink-0 ml-2">{notif.time}</span>
                            </div>
                            <p className="text-xs text-slate-500 leading-snug">{notif.desc}</p>
                          </div>
                        ))}
                      </div>
                      <div className="border-t border-slate-200 p-2 bg-slate-50 text-center">
                        <button 
                          onClick={() => setShowNotifications(false)}
                          className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest hover:text-emerald-800"
                        >
                          Mark all as read
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Inner Scroll Container */}
      <div className="flex-1 overflow-y-auto smooth-scroll flex flex-col">

      {/* --- MAIN CONTENT & SIDEBAR --- */}
      <div className="flex-1 w-full max-w-[1720px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 md:py-8 flex flex-col lg:flex-row gap-6 md:gap-8">
        
        {/* Sidebar */}
        <div className={`lg:w-64 flex-shrink-0 ${sidebarOpen ? 'block mb-6 lg:mb-0' : 'hidden'} lg:block`}>
          <nav className="bg-white rounded-md shadow-sm border border-slate-300 overflow-hidden sticky top-28">
            <div className="p-4 bg-[#1e293b] border-b border-slate-700">
              <h2 className="text-[10px] font-bold text-white uppercase tracking-widest flex items-center gap-2">
                <User size={14} className="text-emerald-400"/> {role} Dashboard
              </h2>
            </div>
            <ul className="divide-y divide-slate-100">
              {getNavItems().map((item) => (
                <li key={item.name}>
                  <button
                    onClick={() => {
                      navigate(item.path);
                      setSidebarOpen(false);
                    }}
                    className={`w-full text-left px-5 py-3.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                      location.pathname === item.path 
                        ? 'bg-emerald-50 text-emerald-800 border-l-4 border-emerald-600' 
                        : 'text-slate-600 hover:bg-slate-50 hover:text-emerald-700 border-l-4 border-transparent'
                    }`}
                  >
                    {item.name}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        {/* Main Content Area */}
        <main className="flex-1 min-w-0">
          <div className="mb-6 flex justify-between items-end border-b-2 border-slate-800 pb-2">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight uppercase">{title}</h2>
              <p className="text-xs text-slate-500 mt-1 font-medium tracking-wide">
                Official {role.toLowerCase()} operations. Data is strictly confidential.
              </p>
            </div>
          </div>
          
          <div className="bg-white rounded-md shadow-sm border border-slate-300 p-0 md:p-6 overflow-hidden">
            {children}
          </div>
        </main>
      </div>

      {/* --- FORMAL GOVT FOOTER --- */}
      <footer className="bg-[#1e293b] text-slate-400 text-xs py-6 border-t-4 border-[#e58a00] mt-auto">
        <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row justify-between items-center gap-4 text-center md:text-left">
          <p>© 2026 PashuSahaya - National Digital Livestock Mission. All Rights Reserved.</p>
          <div className="flex gap-4 font-medium">
            <button className="hover:text-white">Privacy Policy</button>
            <button className="hover:text-white">Terms of Use</button>
            <button className="hover:text-white">NIC Standard</button>
          </div>
        </div>
      </footer>
      </div>
    </div>
  );
}
