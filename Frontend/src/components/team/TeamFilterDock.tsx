import { useEffect, useState } from 'react';
import { Building2, CalendarDays, Globe, RotateCcw } from 'lucide-react';
import CustomDropdown from '../common/CustomDropdown';
import ResponsiveFilters from '../common/ResponsiveFilters';
import { USER_BRANCH_OPTIONS } from '../../lib/access';
import { shortMonthLabel } from '../../hooks/api/scopedPeriod';
import type { LocationKey } from '../../types';
import './TeamFilterDock.css';

const TEAM_BRANCH_OPTIONS: Array<{ value: LocationKey; label: string }> = [
  { value: 'all', label: 'All Branches' },
  ...USER_BRANCH_OPTIONS.map(({ key, label }) => ({ value: key, label })),
];

const COUNTRY_OPTIONS: Array<{ value: 'All' | 'EGY' | 'UAE'; label: string }> = [
  { value: 'All', label: 'All Regions' },
  { value: 'EGY', label: 'Egypt' },
  { value: 'UAE', label: 'UAE' },
];

interface TeamFilterDockProps {
  month: string;
  months: Array<{ value: string; label: string }>;
  region: 'All' | 'EGY' | 'UAE';
  branch: LocationKey;
  onMonthChange: (month: string) => void;
  onRegionChange: (region: 'All' | 'EGY' | 'UAE') => void;
  onBranchChange: (branch: LocationKey) => void;
  onClear: () => void;
}

export default function TeamFilterDock({
  month, months, region, branch, onMonthChange, onRegionChange, onBranchChange, onClear,
}: TeamFilterDockProps) {
  const [compact, setCompact] = useState(() => window.innerWidth < 640);
  useEffect(() => {
    const onResize = () => setCompact(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const activeCount = Number(month !== 'All') + Number(region !== 'All') + Number(branch !== 'all');
  const monthShort = shortMonthLabel(month);
  const mobileMonthLabel = monthShort ? `${monthShort} ’${month.slice(2, 4)}` : undefined;
  const controlClass = 'team-filter-dock__field min-w-0';
  const iconClass = 'size-4 text-[var(--sgh-cyan-primary)]';

  return (
    <div className="team-filter-dock" role="group" aria-label="Team performance filters">
      <CustomDropdown
        ariaLabel="Month"
        value={month}
        options={[{ value: 'All', label: 'All Months' }, ...months]}
        displayLabel={compact ? mobileMonthLabel : undefined}
        onChange={onMonthChange}
        icon={<CalendarDays className={iconClass} aria-hidden="true" />}
        className={controlClass}
        buttonClassName={month !== 'All' ? 'is-filter-active' : undefined}
      />
      <CustomDropdown
        ariaLabel="Region"
        value={region}
        options={COUNTRY_OPTIONS}
        onChange={onRegionChange}
        icon={<Globe className={iconClass} aria-hidden="true" />}
        className={controlClass}
        buttonClassName={region !== 'All' ? 'is-filter-active' : undefined}
      />
      {compact ? (
        <ResponsiveFilters
          activeCount={activeCount}
          onClear={onClear}
          label="More filters"
          triggerLabel="More"
          variant="docked"
          dockPlacement="above"
          className="team-filter-dock__more"
        >
          <label className="grid gap-1.5 text-sm font-semibold text-[var(--text-secondary)]">
            Branch
            <select
              value={branch}
              onChange={(event) => onBranchChange(event.target.value as LocationKey)}
              className="min-h-11 w-full rounded-xl border border-[var(--border-light)] bg-[var(--bg-surface)] px-3 text-[var(--text-primary)]"
            >
              {TEAM_BRANCH_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </ResponsiveFilters>
      ) : (
        <>
          <CustomDropdown
            ariaLabel="Branch"
            value={branch}
            options={TEAM_BRANCH_OPTIONS}
            onChange={onBranchChange}
            icon={<Building2 className={iconClass} aria-hidden="true" />}
            className={controlClass}
            buttonClassName={branch !== 'all' ? 'is-filter-active' : undefined}
          />
          {activeCount > 0 && (
            <button type="button" className="team-filter-dock__clear" onClick={onClear}>
              <RotateCcw className="size-4" aria-hidden="true" />
              Clear filters
            </button>
          )}
        </>
      )}
    </div>
  );
}
