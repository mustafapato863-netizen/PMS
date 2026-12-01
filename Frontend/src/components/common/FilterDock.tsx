import type { ReactNode } from 'react';
import ResponsiveFilters from './ResponsiveFilters';
import './FilterDock.css';

export default function FilterDock({
  primary,
  children,
  label = 'Filters',
  groupLabel = `${label} shortcuts`,
  triggerLabel = 'More',
  activeCount,
  clearableCount,
  onClear,
}: {
  primary: ReactNode;
  children?: ReactNode;
  label?: string;
  groupLabel?: string;
  triggerLabel?: string;
  activeCount?: number;
  clearableCount?: number;
  onClear?: () => void;
}) {
  return (
    <div className="filter-dock" role="group" aria-label={groupLabel}>
      {primary}
      {children && (
        <ResponsiveFilters
          activeCount={activeCount}
          clearableCount={clearableCount}
          onClear={onClear}
          label={label}
          triggerLabel={triggerLabel}
          variant="docked"
          dockPlacement="above"
          className="filter-dock__more"
        >
          {children}
        </ResponsiveFilters>
      )}
    </div>
  );
}
