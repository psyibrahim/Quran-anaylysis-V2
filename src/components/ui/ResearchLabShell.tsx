import React from 'react';
import { X } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { Drawer } from '../overlay/Drawer';

export interface ResearchLabNavItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  count?: string | number;
}

export interface ResearchLabDrawerAction {
  id: string;
  label: string;
  icon?: React.ReactNode;
  activeCount?: number;
  isActive?: boolean;
  onClick: () => void;
  title?: string;
}

export interface ResearchLabShellProps {
  title: string;
  subtitle?: string;
  metaItems?: React.ReactNode[];
  navItems: ResearchLabNavItem[];
  activeNavId: string;
  onSelectNav: (id: string) => void;
  sidebarTitle?: string;
  sidebarFooter?: React.ReactNode;
  drawerActions?: ResearchLabDrawerAction[];
  headerControls?: React.ReactNode;
  toolGuide?: React.ReactNode;
  topNotice?: React.ReactNode;
  subBar?: React.ReactNode;
  headerRowClassName?: string;
  headerTitleWrapperClassName?: string;
  headerTitleClassName?: string;
  children: React.ReactNode;
}

export const ResearchLabShell: React.FC<ResearchLabShellProps> = ({
  title,
  subtitle,
  metaItems,
  navItems,
  activeNavId,
  onSelectNav,
  sidebarTitle = 'محاور المختبر',
  sidebarFooter,
  drawerActions = [],
  headerControls,
  toolGuide,
  topNotice,
  subBar,
  headerRowClassName,
  headerTitleWrapperClassName,
  headerTitleClassName,
  children,
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const visibleMeta = (metaItems || []).filter(Boolean);

  return (
    <div className="w-full space-y-4">
      {/* Compact Single-Row Contextual Top Bar */}
      <header
        className={`rounded-[8px] border px-4 py-3.5 transition-colors ${
          isLight
            ? 'bg-[#FBF9F2] border-[#DED8C9]'
            : 'bg-[#172322] border-[#33433F]'
        }`}
      >
        <div
          className={
            headerRowClassName ||
            'flex flex-col lg:flex-row lg:items-center justify-between gap-3 w-full'
          }
        >
          <div className={headerTitleWrapperClassName || 'flex-1 min-w-0 space-y-1'}>
            <div className="flex items-center gap-2">
              <span className="w-1 h-4 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-[1px] shrink-0" />
              <h1
                className={
                  headerTitleClassName ||
                  `text-lg sm:text-xl font-bold font-heading tracking-tight whitespace-normal ${
                    isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'
                  }`
                }
              >
                {title}
              </h1>
            </div>

            {subtitle && (
              <p
                className={`text-xs leading-relaxed font-sans-arabic max-w-3xl ${
                  isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'
                }`}
              >
                {subtitle}
              </p>
            )}

            {visibleMeta.length > 0 && (
              <div
                className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums pt-0.5 ${
                  isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'
                }`}
              >
                {visibleMeta.map((item, idx) => (
                  <React.Fragment key={idx}>
                    {idx > 0 && <span aria-hidden="true">·</span>}
                    <span>{item}</span>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 justify-start lg:justify-end">
            {headerControls}

            {drawerActions.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={act.onClick}
                title={act.title}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  act.isActive
                    ? isLight
                      ? 'bg-[#E8F1EF] border-[#1A5C5C]/40 text-[#1A5C5C] font-bold'
                      : 'bg-[#183130] border-[#2B7470]/60 text-[#79A9A0] font-bold'
                    : isLight
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] hover:border-[#1A5C5C]/40 hover:bg-[#F1ECE0]'
                      : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] hover:border-[#2B7470]/60 hover:bg-[#192826]'
                }`}
              >
                {act.icon && <span className="shrink-0">{act.icon}</span>}
                <span>{act.label}</span>
                {typeof act.activeCount === 'number' && act.activeCount > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-[4px] font-mono text-[10px] font-bold tabular-nums ${
                      isLight
                        ? 'bg-[#1A5C5C] text-white'
                        : 'bg-[#2B7470] text-[#F4F0E7]'
                    }`}
                  >
                    {act.activeCount}
                  </span>
                )}
              </button>
            ))}

            {toolGuide}
          </div>
        </div>
      </header>

      {topNotice}

      {subBar}

      {/* Mobile / Tablet Compact View Switcher (< lg) */}
      <div className="lg:hidden">
        <div
          className={`p-1.5 rounded-[8px] border flex items-center gap-1 overflow-x-auto scrollbar-none ${
            isLight
              ? 'bg-[#F7F4EA] border-[#DED8C9]'
              : 'bg-[#121C1B] border-[#33433F]'
          }`}
          role="tablist"
          aria-label={sidebarTitle}
        >
          {navItems.map((item) => {
            const isActive = item.id === activeNavId;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectNav(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? isLight
                      ? 'bg-[#1A5C5C] text-white font-bold shadow-2xs'
                      : 'bg-[#2B7470] text-[#F4F0E7] font-bold shadow-2xs'
                    : isLight
                      ? 'text-[#53605E] hover:text-[#0F1419] hover:bg-[#EFECE2]'
                      : 'text-[#A8BCB9] hover:text-[#F4F0E7] hover:bg-[#172322]'
                }`}
              >
                {item.icon && <span className="shrink-0">{item.icon}</span>}
                <span>{item.label}</span>
                {item.count !== undefined && (
                  <span className="font-mono text-[10px] opacity-80 tabular-nums">
                    ({item.count})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Asymmetric Workspace: Sticky RTL Sidebar + Focused Viewport Stage */}
      <div className="flex flex-col lg:flex-row items-start gap-4">
        <aside
          className={`hidden lg:flex flex-col w-60 xl:w-64 shrink-0 sticky top-4 rounded-[8px] border p-2.5 space-y-2 ${
            isLight
              ? 'bg-[#F7F4EA] border-[#DED8C9]'
              : 'bg-[#121C1B] border-[#33433F]'
          }`}
          aria-label={sidebarTitle}
        >
          <div
            className={`px-2 py-1 text-[11px] font-mono font-bold border-b ${
              isLight
                ? 'text-[#53605E] border-[#DED8C9]'
                : 'text-[#8B9B96] border-[#33433F]'
            }`}
          >
            {sidebarTitle}
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const isActive = item.id === activeNavId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectNav(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[6px] text-xs font-sans-arabic text-right transition-colors cursor-pointer ${
                    isActive
                      ? isLight
                        ? 'bg-[#1A5C5C] text-white font-bold shadow-2xs'
                        : 'bg-[#2B7470] text-[#F4F0E7] font-bold shadow-2xs'
                      : isLight
                        ? 'text-[#0F1419] hover:bg-[#EFECE2]'
                        : 'text-[#C7CEC9] hover:bg-[#172322] hover:text-[#F4F0E7]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {item.icon && <span className="shrink-0">{item.icon}</span>}
                    <span className="truncate whitespace-nowrap">{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`font-mono text-[10px] tabular-nums shrink-0 ${
                        isActive
                          ? 'text-white/90'
                          : isLight
                            ? 'text-[#53605E]'
                            : 'text-[#8B9B96]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {sidebarFooter && (
            <div
              className={`pt-2 mt-1 border-t px-1.5 text-[11px] leading-relaxed ${
                isLight
                  ? 'border-[#DED8C9] text-[#53605E]'
                  : 'border-[#33433F] text-[#8B9B96]'
              }`}
            >
              {sidebarFooter}
            </div>
          )}
        </aside>

        {/* Focused Main Viewport Stage */}
        <main className="flex-1 min-w-0 w-full">{children}</main>
      </div>
    </div>
  );
};

export interface LabDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  widthClassName?: string;
  id?: string;
  children: React.ReactNode;
}

export const LabDrawer: React.FC<LabDrawerProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  widthClassName = 'w-full sm:w-[540px] md:w-[640px] max-w-full',
  id,
  children,
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  return (
    <Drawer
      id={id}
      isOpen={isOpen}
      onClose={onClose}
      side="end"
      widthClassName={widthClassName}
      ariaLabel={title}
      className={`border-s ${
        isLight
          ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]'
          : 'bg-[#172322] border-[#33433F] text-[#F4F0E7]'
      }`}
    >
      <div
        className={`px-4 sm:px-5 py-3.5 border-b flex items-start justify-between gap-3 shrink-0 ${
          isLight
            ? 'bg-[#F7F4EA] border-[#DED8C9]'
            : 'bg-[#121C1B] border-[#33433F]'
        }`}
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2">
            {icon && (
              <span
                className={`shrink-0 ${
                  isLight ? 'text-[#1A5C5C]' : 'text-[#79A9A0]'
                }`}
              >
                {icon}
              </span>
            )}
            <h2 className="text-sm sm:text-base font-bold font-heading truncate">
              {title}
            </h2>
          </div>
          {subtitle && (
            <p
              className={`text-[11px] font-sans-arabic leading-relaxed ${
                isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'
              }`}
            >
              {subtitle}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق الدرج"
          className={`p-1.5 rounded-[6px] border transition-colors cursor-pointer shrink-0 ${
            isLight
              ? 'border-[#DED8C9] text-[#53605E] hover:text-[#0F1419] hover:bg-[#EFECE2]'
              : 'border-[#33433F] text-[#A8BCB9] hover:text-[#F4F0E7] hover:bg-[#192826]'
          }`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        {children}
      </div>
    </Drawer>
  );
};
