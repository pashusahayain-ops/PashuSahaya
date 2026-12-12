import { useState, useRef, useEffect } from "react";
import { INDIAN_LANGUAGES, PRIMARY_LANG_CODES, useLanguage } from "../locales/indianLanguages";

export default function LanguageSelector({
  variant = "desktop",
  theme = "light",
  showQuickPills = true,
  quickPillsClassName = "",
  className = ""
}) {
  const { lang, changeLang, t, currentLang } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const popoverRef = useRef(null);

  // Close popover when clicking outside or pressing Escape
  useEffect(() => {
    function handleClickOutside(event) {
      if (popoverRef.current && !popoverRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const filteredLanguages = INDIAN_LANGUAGES.filter((item) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase().trim();
    return (
      item.name.toLowerCase().includes(q) ||
      item.native.toLowerCase().includes(q) ||
      item.code.toLowerCase().includes(q) ||
      (item.region && item.region.toLowerCase().includes(q))
    );
  });

  const isDark = theme === "dark";

  // If full-grid variant (e.g., inside mobile drawer or settings)
  if (variant === "full-grid") {
    return (
      <div className={`w-full space-y-3 ${className}`}>
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-bold tracking-wide uppercase opacity-75">
            {t("officialEighthSchedule", "22 Official Indian Languages")}
          </span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium">
            22+1 Languages
          </span>
        </div>
        <div className="relative">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("searchLanguages", "Search languages...")}
            className="w-full px-3 py-2 text-[12px] rounded-lg border border-stone-200 bg-white/90 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        <div
          className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-64 overflow-y-auto pr-1 lang-scroll-grid"
          style={{
            scrollbarWidth: "thin",
            scrollbarColor: "#0f766e #f1f5f9",
            scrollBehavior: "smooth"
          }}
        >
          {filteredLanguages.map((item) => {
            const active = lang === item.code;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => changeLang(item.code)}
                className={`p-2 rounded-lg text-left text-[11px] flex flex-col justify-between transition-all border ${
                  active
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                    : "bg-white/80 hover:bg-stone-100 text-stone-800 border-stone-200"
                }`}
              >
                <span className="font-bold text-[13px] leading-tight">{item.native}</span>
                <span className={`text-[10px] truncate ${active ? "text-emerald-100" : "text-stone-500"}`}>
                  {item.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Quick primary language buttons (EN, বাংলা, हिन्दी)
  const quickLangs = INDIAN_LANGUAGES.filter((l) => PRIMARY_LANG_CODES.includes(l.code));
  const isOtherActive = !PRIMARY_LANG_CODES.includes(lang);

  return (
    <div
      ref={popoverRef}
      className={`relative inline-flex items-center text-[12px] select-none ${className}`}
      style={{ zIndex: 60 }}
    >
      {/* Container pill */}
      <div
        className={`inline-flex items-center p-0.5 rounded-lg border transition-all ${
          isDark
            ? "bg-stone-900/60 border-stone-700/80 text-white"
            : "bg-stone-100 border-stone-300/80 text-stone-800 shadow-sm"
        }`}
      >
        {showQuickPills && (
          <div className={`flex items-center gap-0.5 mr-0.5 ${quickPillsClassName}`}>
            {quickLangs.map((item) => {
              const active = lang === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => {
                    changeLang(item.code);
                    setIsOpen(false);
                  }}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-all ${
                    active
                      ? isDark
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "bg-white text-emerald-800 shadow-sm font-bold border border-emerald-200"
                      : isDark
                      ? "text-stone-300 hover:text-white hover:bg-white/10"
                      : "text-stone-600 hover:text-stone-900 hover:bg-stone-200/60"
                  }`}
                  aria-pressed={active}
                  title={`${item.name} (${item.native})`}
                >
                  {item.native}
                </button>
              );
            })}
          </div>
        )}

        {/* Trigger for the 22-language popover */}
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-all ${
            isOtherActive
              ? isDark
                ? "bg-emerald-600 text-white shadow-sm"
                : "bg-white text-emerald-800 shadow-sm font-bold border border-emerald-300"
              : isDark
              ? "text-stone-300 hover:text-white hover:bg-white/10"
              : "text-stone-700 hover:text-stone-900 hover:bg-stone-200/60"
          }`}
          aria-expanded={isOpen}
          title="All 22 Official Languages of India"
        >
          <span className="text-[13px] leading-none">🌐</span>
          <span>
            {!showQuickPills ? (
              currentLang ? (currentLang.code === "en" ? "English" : currentLang.native) : "English"
            ) : (
              <>
                <span className="hidden 2xl:inline">
                  {isOtherActive ? currentLang.native : variant === "mobile" ? "22" : "22 Languages"}
                </span>
                <span className="2xl:hidden">
                  {isOtherActive ? currentLang.native : "22"}
                </span>
              </>
            )}
          </span>
          <span className="text-[9px] opacity-70">▾</span>
        </button>
      </div>

      {/* Floating 22 Languages Popover Panel */}
      {isOpen && (
        <div
          className={`absolute right-0 top-full mt-1.5 w-80 sm:w-96 rounded-xl shadow-2xl border p-3.5 z-50 animate-in fade-in zoom-in-95 duration-150 ${
            isDark
              ? "bg-[#18201a] border-emerald-800/60 text-white"
              : "bg-white border-stone-200 text-stone-900"
          }`}
          style={{ minWidth: "280px" }}
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-stone-200 dark:border-stone-800">
            <div>
              <div className="font-bold text-[13px] flex items-center gap-1.5">
                <span>🇮🇳</span>
                <span>{t("all22Languages", "22 Official Languages")}</span>
              </div>
              <div className="text-[10px] text-stone-500 dark:text-stone-400">
                Eighth Schedule • Indian Constitution
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="w-6 h-6 rounded-md hover:bg-stone-200 dark:hover:bg-stone-800 text-stone-500 text-[13px] font-bold grid place-items-center"
              aria-label="Close language selector"
            >
              ✕
            </button>
          </div>

          {/* Search box */}
          <div className="mb-2.5">
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("searchLanguages", "Search languages...")}
              className={`w-full px-2.5 py-1.5 text-[11px] rounded-lg border focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                isDark
                  ? "bg-stone-900 border-stone-700 text-white placeholder-stone-500"
                  : "bg-stone-50 border-stone-200 text-stone-900 placeholder-stone-400"
              }`}
            />
          </div>

          {/* Language Grid */}
          <div
            className="grid grid-cols-2 gap-1.5 max-h-72 overflow-y-auto pr-1 lang-scroll-grid"
            style={{
              scrollbarWidth: "thin",
              scrollbarColor: "#0f766e #f1f5f9",
              scrollBehavior: "smooth"
            }}
          >
            {filteredLanguages.map((item) => {
              const active = lang === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => {
                    changeLang(item.code);
                    setIsOpen(false);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-left text-[11px] flex items-center justify-between transition-all border ${
                    active
                      ? "bg-emerald-600 text-white border-emerald-600 font-semibold shadow-sm"
                      : isDark
                      ? "bg-stone-900/60 hover:bg-stone-800 border-stone-800 text-stone-200"
                      : "bg-stone-50 hover:bg-emerald-50/70 border-stone-200/80 text-stone-800"
                  }`}
                >
                  <div className="min-w-0 pr-1">
                    <div className="font-bold text-[12px] truncate leading-tight">{item.native}</div>
                    <div
                      className={`text-[9px] truncate ${
                        active ? "text-emerald-100" : "text-stone-500 dark:text-stone-400"
                      }`}
                    >
                      {item.name}
                    </div>
                  </div>
                  {active && <span className="text-[12px] text-white shrink-0">✓</span>}
                </button>
              );
            })}
          </div>

          {filteredLanguages.length === 0 && (
            <div className="text-center py-6 text-stone-400 text-[11px]">
              No language found matching &ldquo;{search}&rdquo;
            </div>
          )}

          {/* Footer note */}
          <div className="mt-2.5 pt-2 border-t border-stone-200 dark:border-stone-800 flex items-center justify-between text-[10px] text-stone-500 dark:text-stone-400">
            <span>Currently: <b className="text-emerald-600 dark:text-emerald-400">{currentLang.native} ({currentLang.name})</b></span>
            <span>24x7 Helpline 1962</span>
          </div>
        </div>
      )}
    </div>
  );
}
