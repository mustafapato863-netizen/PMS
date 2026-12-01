import type { ReactNode } from 'react';
import { Calendar, Layers, Lock } from 'lucide-react';
import CustomDropdown from '../../common/CustomDropdown';
import FilterDock from '../../common/FilterDock';

export interface FilterOption {
  value: string;
  label: string;
}

function LabeledFilter({
  label,
  ariaLabel,
  value,
  options,
  allLabel,
  onChange,
  widthClass,
  icon,
  primary = false,
  menuMinWidth,
  locked = false,
  docked = false,
}: {
  label: string;
  ariaLabel: string;
  value: string;
  options: FilterOption[];
  allLabel?: string;
  onChange: (value: string) => void;
  widthClass: string;
  icon?: ReactNode;
  primary?: boolean;
  menuMinWidth?: number;
  /** Fixed by the viewer's role (Manager): shows a lock + "Scoped" and cannot be changed. */
  locked?: boolean;
  docked?: boolean;
}) {
  const dropdownOptions = [...(allLabel ? [{ value: '', label: allLabel }] : []), ...options];
  return (
    <div className={docked ? 'min-w-0' : `flex min-w-0 flex-col items-start gap-[4px] ${widthClass}`}>
      {!docked && <div className="flex items-center gap-[6px]" aria-hidden="true">
        <span className={`text-xs font-semibold leading-normal ${primary ? 'text-[var(--insights-accent-text)]' : 'text-[var(--text-muted)]'}`}>{label}</span>
        {primary && <span className="rounded-full bg-[var(--insights-accent-tag)] px-[6px] py-px text-xs font-semibold leading-normal text-[var(--insights-accent-text)]">Primary</span>}
        {locked && (
          <span className="inline-flex items-center gap-[3px] text-xs font-semibold leading-normal text-[var(--text-muted)]">
            <Lock className="size-[10px]" strokeWidth={2} />
            Scoped
          </span>
        )}
      </div>}
      {locked ? (
        <div
          role="group"
          aria-disabled="true"
          aria-label={`${ariaLabel}: ${dropdownOptions.find((option) => option.value === value)?.label ?? value} (fixed by your role)`}
          data-locked="true"
          className={[
            'flex h-[34px] w-full items-center gap-[8px] rounded-[8px] border pl-[12px] pr-[10px] text-[13px] font-medium',
            'bg-[var(--exec-tile-bg,var(--bg-sunken))] text-[var(--text-secondary)]',
            primary ? 'border-[1.5px] border-[var(--insights-accent)]' : 'border-[var(--insights-card-border)]',
          ].join(' ')}
        >
          {icon}
          <span className="min-w-0 flex-1 truncate">{dropdownOptions.find((option) => option.value === value)?.label ?? value}</span>
          <Lock aria-hidden="true" className="size-[13px] text-[var(--text-muted)]" strokeWidth={1.75} />
        </div>
      ) : (
      <CustomDropdown
        ariaLabel={ariaLabel}
        value={value}
        options={dropdownOptions}
        onChange={(next) => onChange(String(next))}
        icon={icon}
        menuMinWidth={menuMinWidth}
        className={docked ? 'filter-dock__field' : 'w-full'}
        chevronClassName={`size-[16px]! ${primary ? 'text-[var(--insights-accent-text)]!' : ''}`}
        buttonClassName={docked ? (value ? 'is-filter-active' : undefined) : [
          'h-[34px] w-full rounded-[8px]! py-0! pl-[12px]! pr-[10px]! gap-[8px]! text-[13px]! font-medium! shadow-none!',
          'bg-[var(--bg-surface)]! text-[var(--insights-heading)]!',
          primary
            ? 'border-[1.5px]! border-[var(--insights-accent)]! shadow-[0_0_0_3px_var(--insights-accent-ring)]!'
            : 'border-[var(--insights-card-border)]!',
        ].join(' ')}
      />
      )}
    </div>
  );
}

/**
 * Figma 18:12 — title block + DATE / REGIONS / FUNCTIONS (primary) / TEAMS / LEVELS
 * filters. Options arrive already cascaded (Region → Function → Team → Level).
 */
export default function InsightsHeader({
  period,
  periodOptions,
  onPeriodChange,
  periodControl,
  region,
  regionOptions,
  onRegionChange,
  branch,
  branchOptions = [],
  onBranchChange,
  functionValue,
  functionOptions,
  onFunctionChange,
  team,
  teamOptions,
  onTeamChange,
  subTeam,
  subTeamOptions = [],
  onSubTeamChange,
  level,
  levelOptions,
  onLevelChange,
  title = 'Insights',
  subtitle = 'Understand what happened, why it happened, and what to do next.',
  titleBadge,
  intro,
  locked,
  functionSlot,
  additionalFilters,
  additionalActiveCount = 0,
  onClearFilters,
  teamAllLabel = 'All teams',
  teamLabel = 'Teams',
  groupLabel = 'Insights filters',
  periodAriaLabel = 'Insight period',
  rowFrom = 'xl',
}: {
  period: string;
  periodOptions: FilterOption[];
  onPeriodChange: (value: string) => void;
  region: string;
  regionOptions: FilterOption[];
  onRegionChange: (value: string) => void;
  branch?: string;
  branchOptions?: FilterOption[];
  onBranchChange?: (value: string) => void;
  functionValue: string;
  functionOptions: FilterOption[];
  onFunctionChange: (value: string) => void;
  team: string;
  teamOptions: FilterOption[];
  onTeamChange: (value: string) => void;
  subTeam?: string;
  subTeamOptions?: FilterOption[];
  onSubTeamChange?: (value: string) => void;
  level: string;
  levelOptions: FilterOption[];
  onLevelChange: (value: string) => void;
  /** Page title / subtitle (Executive + Function Summary reuse this header). */
  title?: string;
  subtitle?: ReactNode;
  titleBadge?: ReactNode;
  /** Optional role/scope explanation under the reporting-period subtitle. */
  intro?: ReactNode;
  locked?: { region?: boolean; branch?: boolean; function?: boolean; team?: boolean };
  /** Replaces the Functions dropdown (Function Viewer's function switcher). */
  functionSlot?: ReactNode;
  /** Additional page-specific filters displayed in the same filter panel. */
  additionalFilters?: ReactNode;
  additionalActiveCount?: number;
  /** Clear optional filters without changing the selected reporting period. */
  onClearFilters?: () => void;
  /** "All" entry of the Teams filter (Function Summary: "All RCM teams"). */
  teamAllLabel?: string;
  teamLabel?: string;
  groupLabel?: string;
  periodAriaLabel?: string;
  /** Replaces the single-month Date filter (Executive Summary: month or range). */
  periodControl?: ReactNode;
  /** Breakpoint where title and filters share one row (longer titles need 2xl). */
  rowFrom?: 'xl' | '2xl';
}) {
  const activeCount = [region, branch, functionValue, team, subTeam, level].filter(Boolean).length + additionalActiveCount;
  const clearableCount = [
    !locked?.region && region,
    !locked?.branch && branch,
    !locked?.function && !functionSlot && functionValue,
    !locked?.team && team,
    subTeam,
    level,
  ].filter(Boolean).length + additionalActiveCount;

  return (
    <header className={`flex flex-col gap-[16px] pb-[4px] ${rowFrom === '2xl' ? '2xl:flex-row 2xl:items-end' : 'xl:flex-row xl:items-end'}`}>
      <div className="flex min-w-0 flex-1 flex-col gap-[4px] leading-normal">
        <div className="flex flex-wrap items-center gap-[10px]">
          <h1 className="text-[26px] font-bold leading-normal tracking-[-0.48px] text-[var(--insights-heading)] sm:text-[32px]">{title}</h1>
          {titleBadge}
        </div>
        <p className="text-[14px] font-normal text-[var(--text-secondary)]">{subtitle}</p>
        {intro}
      </div>
      <FilterDock
        activeCount={activeCount}
        clearableCount={clearableCount}
        onClear={onClearFilters}
        label={groupLabel}
        primary={
          <>
            {!periodControl && (
              <LabeledFilter
                docked
                label="Date"
                ariaLabel={periodAriaLabel}
                value={period}
                options={periodOptions}
                onChange={onPeriodChange}
                widthClass="w-[140px]"
                icon={<Calendar className="size-[16px] text-[var(--text-secondary)]" strokeWidth={1.5} />}
              />
            )}
            {!locked?.region && <LabeledFilter docked label="Regions" ariaLabel="Region" value={region} options={regionOptions} allLabel="All regions" onChange={onRegionChange} widthClass="w-[136px]" />}
          </>
        }
      >
        <div className="responsive-filter-content responsive-filter-content--insights" role="group" aria-label={groupLabel}>
          {periodControl}
          {locked?.region && <LabeledFilter label="Regions" ariaLabel="Region" value={region} options={regionOptions} allLabel="All regions" onChange={onRegionChange} widthClass="w-[136px]" locked />}
          {onBranchChange && <LabeledFilter label="Branches" ariaLabel="Branch" value={branch ?? ''} options={branchOptions} allLabel="All Branches" onChange={onBranchChange} widthClass="w-[156px]" locked={locked?.branch} />}
          {functionSlot ? <div className="responsive-filter-function-switcher">{functionSlot}</div> : <LabeledFilter
            locked={locked?.function}
            primary
            label="Functions"
            ariaLabel="Function"
            value={functionValue}
            options={functionOptions}
            allLabel="All functions"
            onChange={onFunctionChange}
            widthClass="w-[168px]"
            icon={<Layers className="size-[16px] text-[var(--insights-accent)]" strokeWidth={1.5} />}
          />}
          <LabeledFilter label={teamLabel} ariaLabel={teamLabel === 'Roles' ? 'Marketing role' : 'Team'} value={team} options={teamOptions} allLabel={teamAllLabel} onChange={onTeamChange} widthClass="w-[168px]" menuMinWidth={260} locked={locked?.team} />
          {onSubTeamChange && <LabeledFilter label="Sub-teams" ariaLabel="Sub-team" value={subTeam ?? ''} options={subTeamOptions} allLabel="All Pre-Approvals sub-teams" onChange={onSubTeamChange} widthClass="w-[168px]" menuMinWidth={260} />}
          <LabeledFilter label="Levels" ariaLabel="Performance level" value={level} options={levelOptions} allLabel="All levels" onChange={onLevelChange} widthClass="w-[132px]" />
        </div>
        {additionalFilters}
      </FilterDock>
    </header>
  );
}
