import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import TeamDashboardView from './TeamDashboardView';

const hookState = vi.hoisted(() => ({
  prevPeriodKey: '2026-06' as string | null,
  prevTotalAgents: 8,
  prevAvgScore: 82,
  prevPctAB: 45,
  prevPctDE: 12,
  loading: false,
  totalAgents: 10,
}));

vi.mock('../context/RoleContext', () => ({
  useUserRole: () => ({ role: 'Admin', fetchWithRole: vi.fn() }),
}));
vi.mock('../context/auth', () => ({ useAuth: () => ({ currentUser: null }) }));
vi.mock('../features/executive/useFunctionScope', () => ({
  useFunctionScope: () => ({ restricted: false, allowed: [], allowsTeam: () => true }),
}));
vi.mock('../hooks/useTeamConfig', () => ({ useTeamConfig: () => ({ data: undefined }) }));
vi.mock('../hooks/api/useInsightsWorkspace', () => ({ useInsightsWorkspace: () => ({ data: undefined }) }));
vi.mock('../hooks/useActionStore', () => ({
  useActionStore: () => ({ getActionsForEmployee: () => [], getAllActions: () => [] }),
}));
vi.mock('../lib/apiClient', () => ({ apiFetch: vi.fn(() => Promise.resolve({ success: false })) }));
vi.mock('../hooks/usePerformanceData', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../hooks/usePerformanceData')>()),
  // Headcount 10 against 8 last month, average 85 against 82, A&B 50 against 45, D&E 10 against 12.
  useTeamData: () => ({
    rows: [], avgScore: 85, classCounts: { A: 1, B: 4, C: 3, D: 1, E: 1 }, pctAB: 50, pctDE: 10,
    totalAgents: hookState.totalAgents, uniqueTeamCount: 3, prevMonth: hookState.prevPeriodKey ? 'June' : null,
    prevPeriodKey: hookState.prevPeriodKey, previousPeriodAgents: [],
    loading: hookState.loading, dataSource: 'api', errorMessage: null,
    prevAvgScore: hookState.prevAvgScore, prevPctAB: hookState.prevPctAB, prevPctDE: hookState.prevPctDE,
    prevTotalAgents: hookState.prevTotalAgents,
  }),
  usePerformanceData: () => ({ uniqueMonths: ['July', 'October'], agents: [] }),
}));

function LocationProbe() {
  return <output data-testid="team-search">{useLocation().search}</output>;
}

function renderAllTeams(search: string) {
  return render(
    <>
      <MemoryRouter initialEntries={[`/team/all${search}`]}>
        <LocationProbe />
        <Routes>
          <Route path="/team/:teamId" element={<TeamDashboardView />} />
        </Routes>
      </MemoryRouter>
    </>,
  );
}

beforeEach(() => {
  hookState.prevPeriodKey = '2026-06';
  hookState.prevTotalAgents = 8;
  hookState.prevAvgScore = 82;
  hookState.prevPctAB = 45;
  hookState.prevPctDE = 12;
  hookState.loading = false;
  hookState.totalAgents = 10;
});

describe('All Teams filter dock', () => {
  it('shows the active selections and clears only the report filters in one navigation', () => {
    renderAllTeams('?period=2026-10&region=UAE&location=dubai&level=Employee');
    const dock = screen.getByRole('group', { name: 'Team performance filters' });

    expect(within(dock).getByRole('combobox', { name: 'Month' })).toHaveValue('2026-10');
    expect(within(dock).getByRole('combobox', { name: 'Region' })).toHaveValue('UAE');
    expect(within(dock).getByRole('combobox', { name: 'Branch' })).toHaveValue('dubai');
    expect(screen.queryByRole('dialog', { name: 'Filters' })).not.toBeInTheDocument();

    fireEvent.click(within(dock).getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByTestId('team-search')).toHaveTextContent('?level=Employee');
    expect(within(dock).getByRole('combobox', { name: 'Month' })).toHaveValue('All');
    expect(within(dock).getByRole('combobox', { name: 'Region' })).toHaveValue('All');
    expect(within(dock).getByRole('combobox', { name: 'Branch' })).toHaveValue('all');
  });

  it('keeps the filters available during loading and after an empty result', () => {
    hookState.loading = true;
    renderAllTeams('?region=EGY');
    expect(screen.getByRole('group', { name: 'Team performance filters' })).toBeInTheDocument();

    hookState.loading = false;
    hookState.totalAgents = 0;
    fireEvent.change(screen.getByRole('combobox', { name: 'Month' }), { target: { value: 'July' } });
    expect(screen.getByTestId('team-search')).toHaveTextContent('region=EGY&month=July');
    expect(screen.getByRole('combobox', { name: 'Month' })).toHaveValue('July');
  });

  it('opens the branch in the mobile sheet and updates the URL as soon as it changes', () => {
    vi.stubGlobal('innerWidth', 390);
    try {
      renderAllTeams('');
      const dock = screen.getByRole('group', { name: 'Team performance filters' });
      expect(within(dock).getByRole('combobox', { name: 'Month' })).toBeInTheDocument();
      expect(within(dock).getByRole('combobox', { name: 'Region' })).toBeInTheDocument();
      expect(within(dock).queryByRole('combobox', { name: 'Branch' })).not.toBeInTheDocument();

      fireEvent.click(within(dock).getByRole('button', { name: 'More filters' }));
      const sheet = screen.getByRole('dialog', { name: 'More filters' });
      fireEvent.change(within(sheet).getByRole('combobox', { name: 'Branch' }), { target: { value: 'ajman' } });
      expect(screen.getByTestId('team-search')).toHaveTextContent('?branch=ajman');
      expect(within(sheet).getByRole('combobox', { name: 'Branch' })).toHaveValue('ajman');
      fireEvent.click(within(sheet).getByRole('button', { name: 'Clear filters' }));
      expect(within(sheet).getByRole('combobox', { name: 'Branch' })).toHaveValue('all');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('summary tiles change against the previous month', () => {
  it('shows the change for a selected month against the previous month', () => {
    renderAllTeams('?month=2026-07');

    expect(screen.getByText('+2 vs Jun')).toBeInTheDocument();
    expect(screen.getByText('+3.0 pts vs Jun')).toBeInTheDocument();
    expect(screen.getByText('+5.0 pts vs Jun')).toBeInTheDocument();
    expect(screen.getByText('−2.0 pts vs Jun')).toBeInTheDocument();
    expect(screen.queryByText(/% MoM/)).not.toBeInTheDocument();
  });

  it('shows the same change in All', () => {
    renderAllTeams('');

    expect(screen.getByText('+2 vs Jun')).toBeInTheDocument();
    expect(screen.getByText('+3.0 pts vs Jun')).toBeInTheDocument();
  });

  it('shows a muted No previous month on each tile when there is no previous month with data', () => {
    hookState.prevPeriodKey = null;
    hookState.prevTotalAgents = 0;
    hookState.prevAvgScore = 0;
    hookState.prevPctAB = 0;
    hookState.prevPctDE = 0;
    renderAllTeams('?month=2026-01');

    expect(screen.getAllByText('No previous month')).toHaveLength(4);
  });
});
