import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import * as apiClientModule from '../../lib/apiClient';
import MonthlyPresentationView from './MonthlyPresentationView';
import type { MonthlyPresentationViewProps } from './MonthlyPresentationView';
import { OFFSHORE_EGYPT_SEP_2026_DATA } from './monthlyOverviewData';
import { recommendedActionForKpi, teamActionDueLabel } from './teamDeepDiveData';
import { readKpiTrend } from './components/selectableKpiCardUtils';
import {
  showActionSection,
  showPresentationControl,
  showStoredPlaceholder,
} from './presentationMode';

const monthlyTestState = vi.hoisted(() => ({
  role: 'CEO',
  currentUser: null as null | {
    email: string;
    accessible_regions: string[];
    accessible_functions: string[];
    accessible_branches?: string[];
    assigned_region: string | null;
  },
  catalog: null as null | {
    data: {
      periods: Array<{ year: number; month: string; key: string }>;
      months: string[];
      scopes: Array<{ team: string; region: string | null; performance_level: string; position: string | null }>;
      teams: Array<{ team: string; region: string | null; functions: string[]; performance_levels: string[] }>;
      authorized_functions: string[];
    };
    isLoading: boolean;
    isError: boolean;
    refetch: () => void;
  },
  summary: null as null | {
    data: unknown[];
    isLoading: boolean;
    isError: boolean;
    refetch: () => void;
  },
  actions: [] as unknown[],
}));

vi.mock('../../context/auth', () => ({
  useAuth: () => ({ currentUser: monthlyTestState.currentUser }),
}));

vi.mock('../../context/RoleContext', () => ({
  useUserRole: () => ({
    role: monthlyTestState.role,
  }),
}));

vi.mock('../executive/useSummaryRecords', () => ({
  useSummaryRecords: () => monthlyTestState.summary,
}));

vi.mock('../../hooks/api/usePerformanceCatalog', () => ({
  usePerformanceCatalog: () => monthlyTestState.catalog,
}));

vi.mock('../../hooks/useTeamConfig', () => ({
  useAllTeamConfigs: () => ({ data: undefined, isLoading: false, isError: false }),
}));

const mockSaveAction = vi.fn().mockResolvedValue({
  success: true,
  synced: true,
  message: 'Saved',
});

vi.mock('../../hooks/useActionStore', () => ({
  useActionStore: () => ({
    actions: monthlyTestState.actions,
    saveAction: mockSaveAction,
    getAllActions: () => monthlyTestState.actions,
  }),
}));

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-probe">{location.pathname}{location.search}</div>;
}

function MonthlyPreview(props: MonthlyPresentationViewProps = {}) {
  return <MonthlyPresentationView data={OFFSHORE_EGYPT_SEP_2026_DATA} {...props} />;
}

describe('MonthlyPresentationView — Overview, Call Center Deep Dive & Team Deep Dive', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    monthlyTestState.role = 'CEO';
    monthlyTestState.currentUser = {
      email: 'exec@company.com',
      accessible_regions: ['EGY', 'UAE'],
      accessible_functions: [],
      assigned_region: null,
    };
    monthlyTestState.catalog = {
      data: {
        periods: [{ year: 2026, month: 'September', key: '2026-09' }],
        months: ['September'],
        scopes: [],
        teams: [
          { team: 'Inbound', region: 'EGY', functions: ['Call Center'], performance_levels: ['Employee'] },
          { team: 'Coding EGY', region: 'EGY', functions: ['RCM'], performance_levels: ['Employee'] },
          { team: 'Submission EGY', region: 'EGY', functions: ['RCM'], performance_levels: ['Employee'] },
          { team: 'Pre-Approvals IP', region: 'EGY', functions: ['RCM'], performance_levels: ['Employee'] },
          { team: 'Outbound', region: 'EGY', functions: ['Call Center'], performance_levels: ['Employee'] },
          { team: 'RCM', region: 'EGY', functions: ['RCM'], performance_levels: ['Employee'] },
          { team: 'Marketing', region: 'EGY', functions: ['Marketing'], performance_levels: ['Employee'] },
          { team: 'IT', region: 'EGY', functions: ['IT'], performance_levels: ['Employee'] },
          { team: 'Human Resources', region: 'EGY', functions: ['Human Resources'], performance_levels: ['Employee'] },
          { team: 'Administration', region: 'EGY', functions: ['Administration'], performance_levels: ['Employee'] },
          { team: 'Finance', region: 'EGY', functions: ['Finance'], performance_levels: ['Employee'] },
          { team: 'CSR', region: 'UAE', functions: ['CSR'], performance_levels: ['Employee'] },
          { team: 'Pharmacy', region: 'UAE', functions: ['Pharmacy'], performance_levels: ['Employee'] },
        ],
        authorized_functions: [],
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    };
    monthlyTestState.summary = { data: [], isLoading: false, isError: false, refetch: vi.fn() };
    monthlyTestState.actions = [];
    window.scrollTo = vi.fn();
    localStorage.clear();
  });

  it('shows the review layout while records are still loading', () => {
    monthlyTestState.summary = { data: [], isLoading: true, isError: false, refetch: vi.fn() };
    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <Routes>
          <Route path="/monthly-presentation" element={<MonthlyPresentationView />} />
        </Routes>
      </MemoryRouter>,
    );

    const status = screen.getByTestId('monthly-loading');
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(within(status).getByRole('heading', { name: 'Loading Executive Summary' })).toBeInTheDocument();
    expect(within(status).getByText(/teams and scores available to your account/i)).toBeInTheDocument();
    expect(screen.getByTestId('monthly-loading-preview')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('region-egy')).toBeEnabled();
    expect(screen.getByTestId('region-uae')).toBeEnabled();
  });

  it('keeps a retry message when Monthly Review fails to load', () => {
    monthlyTestState.summary = { data: [], isLoading: false, isError: true, refetch: vi.fn() };
    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <Routes>
          <Route path="/monthly-presentation" element={<MonthlyPresentationView />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByTestId('monthly-data-error')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByTestId('monthly-loading')).not.toBeInTheDocument();
  });

  it.each(['Function Viewer', 'Function Director'])('opens Monthly Review in its authorized scope instead of redirecting to Function Summary', (role) => {
    monthlyTestState.role = role;
    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <Routes>
          <Route path="/monthly-presentation" element={<MonthlyPreview />} />
          <Route path="/function-summary" element={<p>Function Summary</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.queryByText('Function Summary')).not.toBeInTheDocument();
    expect(screen.getByTestId('monthly-assignment-message')).toBeInTheDocument();
  });

  it('auto-opens a single server-assigned function and leaves other functions out of its overview', async () => {
    monthlyTestState.role = 'Function Director';
    monthlyTestState.currentUser!.accessible_functions = ['RCM'];
    monthlyTestState.catalog!.data.authorized_functions = ['RCM'];
    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPreview />
        <LocationProbe />
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByTestId('location-probe').textContent).toContain('deepDive=rcm'));
    expect(screen.getByRole('heading', { name: 'RCM Deep Dive' })).toBeInTheDocument();
    expect(screen.queryByTestId('function-card-marketing')).not.toBeInTheDocument();
  });

  it('keeps multiple assigned functions selectable and hides unassigned functions', () => {
    monthlyTestState.role = 'Function Viewer';
    monthlyTestState.currentUser!.accessible_functions = ['RCM', 'Marketing'];
    monthlyTestState.catalog!.data.authorized_functions = ['RCM', 'Marketing'];
    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPreview />
        <LocationProbe />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('monthly-overview-page')).toBeInTheDocument();
    expect(screen.getByTestId('function-card-rcm')).toBeInTheDocument();
    expect(screen.getByTestId('function-card-marketing')).toBeInTheDocument();
    expect(screen.queryByTestId('function-card-call-center')).not.toBeInTheDocument();
    expect(screen.getByTestId('location-probe').textContent).not.toContain('deepDive=');
  });

  it('does not render an out-of-scope team deep link and clears it from the URL', async () => {
    monthlyTestState.role = 'Function Director';
    monthlyTestState.currentUser!.accessible_functions = ['RCM'];
    monthlyTestState.catalog!.data.authorized_functions = ['RCM'];
    render(
      <MemoryRouter initialEntries={['/monthly-presentation?region=egy&deepDive=rcm&team=marketing']}>
        <MonthlyPreview />
        <LocationProbe />
      </MemoryRouter>,
    );

    expect(screen.queryByTestId('team-deep-dive-page')).not.toBeInTheDocument();
    expect(screen.queryByTestId('role-detail-page')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('location-probe').textContent).not.toContain('team=marketing'));
  });

  it('shows a truthful no-data state and authorized team names instead of the Egypt sample', () => {
    monthlyTestState.catalog!.data.teams.push({
      team: 'Inbound UAE',
      region: 'UAE',
      functions: ['Call Center'],
      performance_levels: ['Employee'],
    });
    render(
      <MemoryRouter initialEntries={['/monthly-presentation?period=2026-10']}>
        <MonthlyPresentationView />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('monthly-no-data')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'No performance data for October 2026' })).toBeInTheDocument();
    const coveredTeams = screen.getByTestId('monthly-teams-without-data');
    expect(within(coveredTeams).getByText(/Inbound/)).toBeInTheDocument();
    expect(within(coveredTeams).queryByText('Inbound UAE')).not.toBeInTheDocument();
    expect(screen.queryByText('86.6%')).not.toBeInTheDocument();
  });

  it('renders Header with title, Offshore Egypt · September 2026 subtitle, region badge, and Page 1 of 6', () => {
    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPreview />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: 'Executive Summary' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Executive Overview')).toBeInTheDocument();
    expect(screen.getByText('Offshore Egypt · September 2026')).toBeInTheDocument();
    expect(screen.getByTestId('header-region-badge')).toHaveTextContent('Offshore Egypt');
    expect(screen.getByTestId('header-page-indicator')).toHaveTextContent('Page 1 of 6');
    expect(document.body).toHaveClass('mp-mac-cursor');
    expect(screen.queryByRole('navigation', { name: 'Page sections' })).not.toBeInTheDocument();
  });

  it('renders Overall Company Performance with 86.6%, Grade C, 13.4% below target, +0.5% vs August, Current/Gap (without Target tile), and evaluation note', () => {
    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPreview />
      </MemoryRouter>,
    );

    const overallSection = screen.getByRole('region', {
      name: 'Overall Company Performance',
    });

    expect(within(overallSection).getByTestId('overall-score-value')).toHaveTextContent(
      '86.6%',
    );
    expect(within(overallSection).getByText('Grade C')).toBeInTheDocument();
    expect(
      within(overallSection).getByTestId('overall-target-statement'),
    ).toHaveTextContent('13.4% below target');
    expect(
      within(overallSection).getByTestId('overall-movement-badge'),
    ).toHaveTextContent('+0.5% vs August');
    expect(within(overallSection).getByText('Current')).toBeInTheDocument();
    expect(within(overallSection).getByText('Gap')).toBeInTheDocument();
    expect(within(overallSection).queryByText('Target')).not.toBeInTheDocument();
  });

  it('renders all 7 Functions Overview cards and navigates on RCM click', () => {
    const onSelectFunction = vi.fn();
    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPreview onSelectFunction={onSelectFunction} />
        <LocationProbe />
      </MemoryRouter>,
    );

    for (const slug of [
      'rcm',
      'marketing',
      'it',
      'call-center',
      'human-resources',
      'administration',
      'finance',
    ]) {
      expect(screen.getByTestId(`function-card-${slug}`)).toBeInTheDocument();
    }

    fireEvent.click(screen.getByTestId('function-card-rcm'));
    expect(onSelectFunction).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('location-probe').textContent).toContain('deepDive=rcm');
    expect(screen.getByTestId('location-probe').textContent).not.toContain('function-summary');
    expect(screen.getByRole('heading', { name: 'RCM Deep Dive' })).toBeInTheDocument();
  });

  it('opens Call Center Deep Dive with real employees, support positions, and expandable 6-Month KPI trends', () => {
    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPreview />
        <LocationProbe />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTestId('function-card-call-center'));

    expect(screen.getByTestId('call-center-deep-dive-page')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Page sections' })).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Call Center Deep Dive' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('deep-dive-function-score')).toHaveTextContent('90.4%');
    const ccTrend = screen.getByTestId('function-score-trend');
    expect(ccTrend).toBeInTheDocument();
    expect(within(ccTrend).getByText('6-month function score')).toBeInTheDocument();
    expect(within(ccTrend).getByText('Target: 100%')).toBeInTheDocument();

    // Layer 1: Inbound & Outbound Agent Team Cards
    const inboundCard = screen.getByTestId('agent-team-card-inbound-agents');
    expect(within(inboundCard).getByText('Inbound Agents')).toBeInTheDocument();
    expect(within(inboundCard).getByText('92.6%')).toBeInTheDocument();
    expect(within(inboundCard).getByText('35 agents')).toBeInTheDocument();

    const outboundCard = screen.getByTestId('agent-team-card-outbound-agents');
    expect(within(outboundCard).getByText('Outbound Agents')).toBeInTheDocument();
    expect(within(outboundCard).getByText('87.7%')).toBeInTheDocument();
    expect(within(outboundCard).getByText('7 agents')).toBeInTheDocument();

    // Layer 2: Support Positions with real holders
    expect(screen.getByTestId('impact-badge-pos-trainer')).toHaveTextContent(
      'Strong Impact',
    );
    expect(screen.getByText('Hagar Ahmed Amin Diab')).toBeInTheDocument();
    expect(screen.getByText('Fahmy Sabry El-Saadany')).toBeInTheDocument();

    // Key Agent KPIs + 6-Month Actual vs Target Trend toggle
    expect(screen.queryByTestId('kpi-trend-panel-kpi-aht')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('toggle-kpi-trend-kpi-aht'));
    const trendPanel = screen.getByTestId('kpi-trend-panel-kpi-aht');
    expect(trendPanel).toBeInTheDocument();
    expect(within(trendPanel).getByText(/Target vs Execution:/i)).toBeInTheDocument();

    // Real Agents Needing Attention
    expect(screen.getByText('Rawan Mohamed Salah Elnajjar')).toBeInTheDocument();
    expect(screen.getByText('Maryam Elsayed Mahmoud Eid')).toBeInTheDocument();
  });

  it(
    'navigates from Call Center Deep Dive to Inbound Team Deep Dive and renders all 6 required sections with full-word grades',
    () => {
    render(
      <MemoryRouter initialEntries={['/monthly-presentation?deepDive=call-center']}>
        <MonthlyPreview />
        <LocationProbe />
      </MemoryRouter>,
    );

    // Click Inbound Agents card on Call Center Deep Dive
    fireEvent.click(screen.getByTestId('agent-team-card-inbound-agents'));

    // Verify URL & Team Deep Dive Page
    expect(screen.getByTestId('location-probe').textContent).toContain('team=inbound');
    expect(screen.getByTestId('team-deep-dive-page')).toBeInTheDocument();

    // 1. Header with breadcrumb & full-word grade
    const breadcrumb = screen.getByTestId('team-deep-dive-breadcrumb');
    expect(within(breadcrumb).getByText('Executive Summary')).toBeInTheDocument();
    expect(within(breadcrumb).getByText('Call Center')).toBeInTheDocument();
    expect(within(breadcrumb).getByText('Inbound Agents')).toBeInTheDocument();
    expect(screen.getByTestId('team-deep-dive-score')).toHaveTextContent('92.6%');
    expect(screen.getByText('Meet Expectations')).toBeInTheDocument();

    // 2. Key Team KPIs — headcount "met" chip is gone; arrow color follows KPI direction
    const ahtCard = screen.getByTestId('team-kpi-card-AHT');
    const bookingCard = screen.getByTestId('team-kpi-card-Booking');
    const attendanceCard = screen.getByTestId('team-kpi-card-Attendance');
    const qualityCard = screen.getByTestId('team-kpi-card-Quality');
    for (const card of [ahtCard, bookingCard, attendanceCard, qualityCard]) {
      expect(card.textContent).not.toMatch(/\d+\/\d+\s*met/);
    }
    // AHT is lower-better, so an increase is red even though the glyph points up.
    expect(within(ahtCard).getByText('+0.28 min vs August')).toHaveClass('text-rose-700');
    expect(within(bookingCard).getByText('+3.8% vs August')).toHaveClass('text-emerald-700');
    // Attendance is still off target, but the month moved the right way.
    expect(within(attendanceCard).getByText('+0.8% vs August')).toHaveClass('text-emerald-700');

    // 3. KPI Trend Explorer (switch tabs & check diagnosis)
    expect(screen.getByTestId('kpi-trend-explorer')).toBeInTheDocument();
    expect(screen.getByTestId('trend-explorer-diagnosis')).toHaveTextContent(
      /Execution is the primary issue, not the 2.50 min target/i,
    );
    fireEvent.click(screen.getByTestId('trend-kpi-switcher-Booking'));
    expect(screen.getByTestId('trend-explorer-diagnosis')).toHaveTextContent(
      /Booking Rate target was raised from 46.0% to 65.0% in June/i,
    );

    // 4. Agents — Average and Below (real employees, full-word grades)
    const table = screen.getByTestId('agents-average-below-table');
    expect(within(table).getByText('Maryam Elsayed Mahmoud Eid')).toBeInTheDocument();
    expect(within(table).getByText('Abdulrahman Said Sayed Helal')).toBeInTheDocument();
    expect(within(table).getAllByText('Average').length).toBeGreaterThan(0);

    // 5. Individual Action Plan cards (editable)
    const maryamCard = screen.getByTestId(
      'individual-action-card-Maryam Elsayed Mahmoud Eid',
    );
    expect(maryamCard).toBeInTheDocument();
    expect(within(maryamCard).getByText('Average')).toBeInTheDocument();

    // 6. Team-Level Action Plan cards
    expect(
      screen.getByRole('heading', { name: 'Team-Level Action Plan' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Deploy live AHT pacing alerts/i),
    ).toBeInTheDocument();

    // Switch to Outbound Agents via team switcher
    fireEvent.click(screen.getByTestId('switch-team-outbound'));
    expect(screen.getByTestId('team-deep-dive-score')).toHaveTextContent('87.7%');
    expect(
      within(screen.getByTestId('agents-average-below-table')).getByText(
        'Rawan Mohamed Salah Elnajjar',
      ),
    ).toBeInTheDocument();

    // Navigate back to Call Center Deep Dive via breadcrumb
    fireEvent.click(screen.getByTestId('breadcrumb-call-center'));
    expect(
      screen.getByRole('heading', { name: 'Call Center Deep Dive' }),
    ).toBeInTheDocument();
  });

  it('opens RCM, Marketing, IT, Call Center, and Human Resources inside the presentation', () => {
    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPreview />
        <LocationProbe />
      </MemoryRouter>,
    );

    const cases = [
      ['rcm', 'RCM Deep Dive'],
      ['marketing', 'Marketing Deep Dive'],
      ['it', 'IT Deep Dive'],
      ['call-center', 'Call Center Deep Dive'],
      ['human-resources', 'Human Resources Deep Dive'],
    ] as const;

    for (const [slug, heading] of cases) {
      fireEvent.click(screen.getByTestId(`function-card-${slug}`));
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
      expect(screen.getByTestId('location-probe').textContent).toContain(`deepDive=${slug}`);
      expect(screen.getByTestId('location-probe').textContent).not.toContain('function-summary');
      fireEvent.click(screen.getByTestId('back-to-monthly-overview'));
      expect(screen.getByTestId('monthly-overview-page')).toBeInTheDocument();
    }
  }, 15000);

  it('opens a support position role detail with the 6-month chart, accountability, and a new action', async () => {
    render(
      <MemoryRouter initialEntries={['/monthly-presentation?deepDive=call-center']}>
        <MonthlyPreview />
        <LocationProbe />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTestId('support-position-card-pos-trainer'));

    expect(screen.getByTestId('location-probe').textContent).toContain('role=trainer');
    expect(screen.getByTestId('role-detail-page')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Trainer' })).toBeInTheDocument();
    expect(screen.getByText('Hagar Ahmed Amin Diab')).toBeInTheDocument();
    expect(screen.getAllByText('Excellent').length).toBeGreaterThan(0);
    expect(screen.getByTestId('role-impact-badge')).toHaveTextContent('Strong');

    const chart = screen.getByTestId('role-kpi-chart');
    expect(chart.querySelector('[data-series="actual"]')).toBeTruthy();
    expect(chart.querySelector('[data-series="target"]')?.getAttribute('stroke-dasharray')).toBe('6 4');
    expect(screen.getByTestId('role-accountability')).toHaveTextContent(/accountable/i);

    // Presentation Mode is enabled by default; exit it to add a new corrective action.
    fireEvent.click(screen.getByRole('switch', { name: 'Presentation Mode' }));

    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Coach the four inbound agents below 50% booking.' },
    });
    fireEvent.change(screen.getByLabelText('Owner'), { target: { value: 'Call Center Trainer' } });
    fireEvent.change(screen.getByLabelText('Due date'), { target: { value: '2026-10-20' } });
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'Open' } });
    fireEvent.change(screen.getByLabelText('Expected impact'), { target: { value: '+0.7% booking' } });
    fireEvent.click(screen.getByTestId('save-role-action'));

    await waitFor(() => expect(mockSaveAction).toHaveBeenCalledTimes(1));
    expect(mockSaveAction).toHaveBeenCalledWith(
      expect.objectContaining({
        employee_name: 'Hagar Ahmed Amin Diab',
        team: 'Trainer',
        action_text: 'Coach the four inbound agents below 50% booking.',
        due_date: '2026-10-20',
      }),
    );
  }, 15000);

  it('opens Team Leader role detail showing separated individual members with actual performance', async () => {
    render(
      <MemoryRouter initialEntries={['/monthly-presentation?deepDive=call-center&role=team-leader']}>
        <MonthlyPreview />
        <LocationProbe />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('role-detail-page')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Team Leader' })).toBeInTheDocument();
    expect(screen.getByText(/2 people in this role/i)).toBeInTheDocument();
    expect(screen.getByText(/1 Average or below/i)).toBeInTheDocument();
    expect(screen.getByTestId('role-detail-score')).toHaveTextContent('89.8%');

    // Focus Cohort initially shows only Amr Badawy (score < 90%)
    const cohortBadge = screen.getByText(/1 of 2 people require action/i);
    expect(cohortBadge).toBeInTheDocument();

    const membersTable = screen.getByTestId('role-members-table');
    expect(within(membersTable).getByText(/Amr Badawy/i)).toBeInTheDocument();
    expect(within(membersTable).getByText('86.3%')).toBeInTheDocument();
    expect(within(membersTable).queryByText(/Adham Sameh/i)).not.toBeInTheDocument();

    // Toggle "View All (2)" to reveal Adham Sameh
    const toggleBtn = screen.getByTestId('toggle-show-all-members');
    expect(toggleBtn).toHaveTextContent('View All (2)');
    fireEvent.click(toggleBtn);

    expect(within(membersTable).getByText(/Amr Badawy/i)).toBeInTheDocument();
    expect(within(membersTable).getByText(/Adham Sameh/i)).toBeInTheDocument();
    expect(within(membersTable).getByText('93.4%')).toBeInTheDocument();

    // 1-on-1 Individual Action Plan displays individual coaching
    const indActionSection = screen.getByTestId('role-individual-action-plan-section');
    expect(within(indActionSection).getByRole('heading', { name: /Amr Badawy/i })).toBeInTheDocument();
  });

  it('aggregates roles into single cards on the Function Deep Dive and shows individual people only inside Role Detail', () => {
    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPreview />
        <LocationProbe />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTestId('function-card-marketing'));
    expect(screen.getByTestId('deep-dive-function-score')).toHaveTextContent('79.6%');

    // Dragging vs Carrying role hierarchy (grouped by role: 6 dragging roles in single-row carousel of 4, 3 carrying roles in Marketing)
    const draggingSection = screen.getByTestId('roles-dragging');
    expect(draggingSection).toHaveTextContent('6 roles below 90%');
    expect(draggingSection).toHaveTextContent('Web Developer');
    expect(draggingSection).toHaveTextContent('Social Media Specialist');
    expect(draggingSection).toHaveTextContent('Media Buyer');
    expect(draggingSection).toHaveTextContent('Primary drag:');
    expect(screen.getByTestId('dragging-roles-carousel')).toHaveTextContent('1–4 of 6');

    // Slide single-row carousel to reveal Graphic Designer (6th dragging role)
    fireEvent.click(screen.getByTestId('dragging-roles-next'));
    fireEvent.click(screen.getByTestId('dragging-roles-next'));
    expect(screen.getByTestId('dragging-roles-carousel')).toHaveTextContent('3–6 of 6');

    // Graphic Designer is a single aggregated card (87.8% combined score across 3 people)
    const graphicDesignerCard = screen.getByTestId('role-card-graphic-designer');
    expect(graphicDesignerCard).toHaveTextContent('Graphic Designer');
    expect(graphicDesignerCard).toHaveTextContent('87.8%');
    expect(graphicDesignerCard).toHaveTextContent('3 people');

    const carryingSection = screen.getByTestId('roles-carrying');
    expect(carryingSection).toHaveTextContent('3 at or above 90%');
    expect(carryingSection).toHaveTextContent('Creative Director');
    expect(carryingSection).toHaveTextContent('Content Writer');
    expect(carryingSection).toHaveTextContent('Account Manager');
    expect(screen.getAllByText('Below Average').length).toBeGreaterThan(0);

    // Individual employee names MUST NOT appear on the Function Deep Dive page
    expect(screen.queryByText(/Abdelrahman Yousry/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Elsayed Mohamed/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Asser Mohamed/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Mohamed Abdelmegid Diab/i)).not.toBeInTheDocument();

    // Key Function KPIs rendered as structured cards with expandable 6-Mo Trend
    const responseTimeKpiCard = screen.getByTestId('function-kpi-card-mkt-kpi-response-time');
    expect(within(responseTimeKpiCard).getByText('Social Media Response Time')).toBeInTheDocument();
    expect(within(responseTimeKpiCard).getByText('208.00 min')).toBeInTheDocument();
    expect(within(responseTimeKpiCard).getByText('31.00 min')).toBeInTheDocument();
    expect(within(responseTimeKpiCard).getByText('+42.00 min vs August (Slower)')).toHaveClass(
      'text-rose-700',
    );
    const editsKpiCard = screen.getByTestId('function-kpi-card-mkt-kpi-edits');
    expect(within(editsKpiCard).getByText('-1.2% vs August (Improving)')).toHaveClass(
      'text-emerald-700',
    );
    fireEvent.click(screen.getByTestId('toggle-kpi-trend-mkt-kpi-response-time'));
    expect(screen.getByTestId('kpi-trend-panel-mkt-kpi-response-time')).toBeInTheDocument();

    // Priority Actions rendered as structured prototype cards with overall expected impact
    expect(screen.getByText('+10.2% expected lift')).toBeInTheDocument();
    expect(screen.getByText('79.6% → 89.8%')).toBeInTheDocument();
    const firstActionCard = screen.getByTestId('position-action-mkt-act-1');
    expect(within(firstActionCard).getByText(/Owner: Social Media Head/i)).toBeInTheDocument();
    expect(within(firstActionCard).getByText(/\+3.6% expected lift/i)).toBeInTheDocument();
    expect(
      within(firstActionCard).getByText(/Social Media Response Time \(208 min → ≤ 35 min\)/i),
    ).toBeInTheDocument();

    // Drill into Graphic Designer Role Detail — individual employees appear in the People in this Role table
    fireEvent.click(graphicDesignerCard);
    expect(screen.getByTestId('location-probe').textContent).toContain('deepDive=marketing');
    expect(screen.getByTestId('location-probe').textContent).toContain('role=graphic-designer');
    expect(screen.getByTestId('role-detail-page')).toBeInTheDocument();
    expect(screen.getByTestId('role-detail-score')).toHaveTextContent('87.8%');
    const membersTable = screen.getByTestId('role-members-table');
    // Only Average or below (score < 90) shown by default
    expect(within(membersTable).getByText('Abdulwahab')).toBeInTheDocument();
    expect(within(membersTable).getByText('Asser Mohamed')).toBeInTheDocument();
    expect(within(membersTable).queryByText('Elsayed Mohamed')).not.toBeInTheDocument();

    // Toggle "View All (3)" to reveal all people in the role
    fireEvent.click(screen.getByTestId('toggle-show-all-members'));
    expect(within(membersTable).getByText('Elsayed Mohamed')).toBeInTheDocument();

    // Verify 360-Profile interactive 6-month trend component is rendered
    expect(screen.getByTestId('profile-360-trend-container')).toBeInTheDocument();
    // Verify Individual Action Plan section with Main Issue is rendered for employees
    const indActionSection = screen.getByTestId('role-individual-action-plan-section');
    expect(indActionSection).toBeInTheDocument();
    expect(within(indActionSection).getAllByText(/Main Issue:/i).length).toBeGreaterThan(0);
    // Verify KPI cards show Contribution, Weight, % of target, and Biggest Gap Driver
    expect(screen.getByTestId('biggest-gap-summary-pill')).toHaveTextContent(/Biggest Gap Driver:/i);
    expect(screen.getAllByText(/Contribution/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Weight/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/% of target/i).length).toBeGreaterThan(0);

    // Verify top-to-bottom section order matches Call Center Team Deep Dive:
    // 1. Header -> 2. KPI Cards -> 3. 6-Month Trend -> 4. Employees Table -> 5. Actions/Decisions
    const kpiSection = screen.getByTestId('role-kpis');
    const trendSection = screen.getByTestId('profile-360-trend-container');
    const membersSection = screen.getByTestId('role-members-section');
    const actionsSection = screen.getByTestId('role-actions-section');
    expect(
      kpiSection.compareDocumentPosition(trendSection) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      trendSection.compareDocumentPosition(membersSection) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      membersSection.compareDocumentPosition(indActionSection) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      indActionSection.compareDocumentPosition(actionsSection) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Navigate back to Marketing and verify single-row KPI carousel controls (<= 4 cards visible at once)
    fireEvent.click(screen.getByTestId('breadcrumb-function'));
    fireEvent.click(screen.getByTestId('role-card-media-buyer'));
    expect(screen.getByTestId('kpi-carousel-controls')).toBeInTheDocument();
    const visibleButtons = screen
      .getByTestId('role-kpis')
      .querySelectorAll('button[data-testid^="role-kpi-"]');
    expect(visibleButtons.length).toBeGreaterThan(0);
    expect(visibleButtons.length).toBeLessThanOrEqual(4);

    // Navigate back to Marketing and drill into Web Developer Role Detail (single-person role)
    fireEvent.click(screen.getByTestId('breadcrumb-function'));
    fireEvent.click(screen.getByTestId('role-card-web-developer'));
    expect(screen.getByTestId('location-probe').textContent).toContain('role=web-developer');
    expect(screen.getByTestId('role-detail-score')).toHaveTextContent('52.5%');
    expect(screen.getAllByText('Abdelrahman Yousry Abdelaziz Hamdy').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Unsatisfactory').length).toBeGreaterThan(0);
    const chart = screen.getByTestId('role-kpi-chart');
    expect(chart.querySelector('[data-series="actual"]')).toBeTruthy();
    expect(chart.querySelector('[data-series="target"]')?.getAttribute('stroke-dasharray')).toBe('6 4');
    expect(chart.querySelector('[data-series="target"]')?.getAttribute('stroke')).toBe('#d97706');
    expect(screen.getByTestId('role-kpi-structural-diagnosis')).toBeInTheDocument();
    expect(screen.getByTestId('role-accountability')).toBeInTheDocument();
    expect(screen.getAllByText(/Affects KPI:/i).length).toBeGreaterThan(0);
  });

  it('opens any measured team, including Coding EGY, and a teams-at-risk row', () => {
    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPreview />
        <LocationProbe />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTestId('team-at-risk-coding-egy'));
    expect(screen.getByTestId('location-probe').textContent).toContain('deepDive=rcm');
    expect(screen.getByTestId('location-probe').textContent).toContain('team=coding');
    expect(screen.getByTestId('team-deep-dive-page')).toBeInTheDocument();
    expect(screen.getByTestId('team-deep-dive-score')).toHaveTextContent('53.6%');
    const breadcrumb = screen.getByTestId('team-deep-dive-breadcrumb');
    expect(within(breadcrumb).getByText('RCM')).toBeInTheDocument();
    expect(within(breadcrumb).getByText('Coding EGY')).toBeInTheDocument();
    expect(screen.getAllByText('Unsatisfactory').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Mohamed Galal Ali Abbas').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByTestId('switch-team-submission-egy'));
    expect(screen.getByTestId('team-deep-dive-score')).toHaveTextContent('71.6%');
    expect(screen.getAllByText('Salma Nagy Ali Hendy').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByTestId('breadcrumb-function'));
    fireEvent.click(screen.getByTestId('agent-team-card-pre-approvals-ip'));
    expect(screen.getByTestId('location-probe').textContent).toContain('team=pre-approvals-ip');
    expect(screen.getByTestId('team-deep-dive-score')).toHaveTextContent('82.8%');
    expect(screen.getAllByText('Average').length).toBeGreaterThan(0);
  });

  it('opens the same function deep dive and role detail for every role-based function', () => {
    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPreview />
        <LocationProbe />
      </MemoryRouter>,
    );

    for (const slug of ['marketing', 'it', 'human-resources', 'administration', 'finance']) {
      fireEvent.click(screen.getByTestId(`function-card-${slug}`));
      const page = screen.getByTestId('function-deep-dive-page');
      expect(page).toBeInTheDocument();
      expect(screen.getByTestId('deep-dive-function-score')).toBeInTheDocument();
      const fnTrend = screen.getByTestId('function-score-trend');
      expect(fnTrend).toBeInTheDocument();
      expect(within(fnTrend).getByText('6-month function score')).toBeInTheDocument();
      expect(within(fnTrend).getByText('Target: 100%')).toBeInTheDocument();
      expect(screen.getByTestId('diagnostic-narrative')).toBeInTheDocument();
      expect(screen.getByTestId('roles-dragging')).toBeInTheDocument();
      expect(screen.getByTestId('roles-carrying')).toBeInTheDocument();
      expect(screen.queryByTestId('call-center-deep-dive-page')).not.toBeInTheDocument();

      const roleCard = page.querySelector('[data-testid^="role-card-"]');
      expect(roleCard).toBeTruthy();
      fireEvent.click(roleCard as HTMLElement);

      expect(screen.getByTestId('role-detail-page')).toBeInTheDocument();
      expect(screen.getByTestId('location-probe').textContent).toContain(`deepDive=${slug}`);
      expect(screen.getByTestId('location-probe').textContent).toContain('role=');
      const chart = screen.getByTestId('role-kpi-chart');
      expect(chart.querySelector('[data-series="actual"]')).toBeTruthy();
      expect(chart.querySelector('[data-series="actual-area"]')).toBeTruthy();
      expect(chart.querySelector('[data-series="target"]')?.getAttribute('stroke-dasharray')).toBe('6 4');

      fireEvent.click(screen.getByTestId('breadcrumb-function'));
      expect(screen.getByTestId('function-deep-dive-page')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('back-to-monthly-overview'));
      expect(screen.getByTestId('monthly-overview-page')).toBeInTheDocument();
    }
  }, 15000);

  it('specializes a shared KPI recommendation from each agent issue and prints a stored due date unchanged', () => {
    const slower = recommendedActionForKpi(
      'AHT',
      'AHT (Handle Time)',
      'Inbound',
      '4.25 min',
      '2.50 min',
      'AHT at 4.25 min (vs 2.50 min target) & Booking Rate at 40.4%',
    );
    const slowerStill = recommendedActionForKpi(
      'AHT',
      'AHT (Handle Time)',
      'Inbound',
      '5.03 min',
      '2.50 min',
      'AHT at 5.03 min (vs 2.50 min target) & Booking Rate at 47.8%',
    );
    expect(slower.actionText).not.toBe(slowerStill.actionText);
    expect(slower.actionText).toContain('4.25 min');
    expect(slowerStill.actionText).toContain('5.03 min');
    expect(slower.actionText).not.toContain('Specific issue:');
    expect(teamActionDueLabel(undefined)).toBe('No due date');
    expect(teamActionDueLabel('   ')).toBe('No due date');
    expect(teamActionDueLabel('2026-11-02')).toBe('2026-11-02');
  });

  it('colors a KPI move by whether that direction helps the metric', () => {
    expect(readKpiTrend('▲ +9.0% vs August', 'higher')).toMatchObject({
      direction: 'up',
      favorable: true,
      text: '+9.0% vs August',
    });
    expect(readKpiTrend('▼ -0.1% vs August', 'higher')).toMatchObject({
      direction: 'down',
      favorable: false,
      text: '-0.1% vs August',
    });
    expect(readKpiTrend('▲ +0.28 min vs August', 'lower')).toMatchObject({
      direction: 'up',
      favorable: false,
    });
    expect(readKpiTrend('▼ -1.2% vs August (Improving)', 'lower')).toMatchObject({
      direction: 'down',
      favorable: true,
      text: '-1.2% vs August (Improving)',
    });
    expect(readKpiTrend('● 100.0% vs August (Target Met)', 'higher')).toMatchObject({
      direction: 'flat',
      favorable: null,
      text: '100.0% vs August (Target Met)',
    });
    expect(readKpiTrend('—', 'higher')).toMatchObject({
      direction: 'flat',
      favorable: null,
      text: '—',
    });
  });

  it('keeps deep-dive cards scannable, clickable, and bound to the overview trend', () => {
    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPreview />
        <LocationProbe />
      </MemoryRouter>,
    );

    const trendCard = screen.getByTestId('six-month-score-trend');
    expect(within(trendCard).getByRole('heading', { name: 'Company Score Trend' })).toBeInTheDocument();
    expect(within(trendCard).getByText('6-month trajectory against 100% target and 90% healthy threshold')).toBeInTheDocument();
    const chart = within(trendCard).getByTestId('executive-trend-chart');
    expect(chart.querySelector('path')).toBeTruthy();
    expect(chart.querySelector('line')).toBeTruthy();
    expect(chart.textContent).toMatch(/Target\s+100%/);
    expect(chart.textContent).toMatch(/100%/);
    expect(chart.textContent).not.toMatch(/10[1-9]%/);
    for (const point of OFFSHORE_EGYPT_SEP_2026_DATA.trend) {
      expect(chart.textContent).toContain(point.month);
      const marker = chart.querySelector(`[aria-label*="${point.month}"]`);
      const label = marker?.getAttribute('aria-label') ?? '';
      const score = point.score.toFixed(1);
      expect(label.includes(score) || label.includes(score.replace('.', ','))).toBe(true);
    }
    const lastTrend = OFFSHORE_EGYPT_SEP_2026_DATA.trend.at(-1);
    expect(trendCard.textContent).toContain(`${OFFSHORE_EGYPT_SEP_2026_DATA.trend[0].month} ·${OFFSHORE_EGYPT_SEP_2026_DATA.trend[0].score.toFixed(1)}%`);
    expect(trendCard.textContent).toContain(`${lastTrend?.month} ·${lastTrend?.score.toFixed(1)}%`);

    const expectDrillLink = (label: string) => {
      const links = screen.getAllByText(label);
      expect(links.length).toBeGreaterThan(0);
      for (const link of links) {
        if (label === 'View role') {
          expect(link.className).toContain('w-full');
          expect(link.className).toContain('rounded-lg');
          expect(link.className).toContain('justify-center');
          expect(link.className).toContain('font-bold');
          expect(link.className).not.toContain('underline');
        } else if (label === 'Open Team' || label === 'Open role detail') {
          expect(link.className).toContain('text-blue-700');
          expect(link.className).toContain('group-hover:text-blue-950');
          expect(link.className).toContain('group-hover:bg-blue-100');
          expect(link.className).not.toContain('group-hover:underline');
        } else {
          expect(link.className).toContain('text-blue-700');
          expect(link.className).toContain('group-hover:underline');
        }
        expect(link.querySelector('svg')?.getAttribute('class') ?? '').toContain('group-hover:translate-x-0.5');
      }
    };

    fireEvent.click(screen.getByTestId('function-card-call-center'));
    expectDrillLink('Open Team');
    expectDrillLink('Open role detail');
    const inbound = screen.getByTestId('agent-team-card-inbound-agents');
    expect(within(inbound).getByText('92.6%')).toBeInTheDocument();
    expect(within(inbound).getByText('Meet Expectations')).toBeInTheDocument();
    expect(within(inbound).getByText('Gap')).toBeInTheDocument();
    expect(within(inbound).getByText(/Diagnosis:/)).toBeInTheDocument();
    const trainer = screen.getByTestId('support-position-card-pos-trainer');
    const trainerDiagnosis = within(trainer).getByTestId('support-diagnosis-pos-trainer');
    expect(trainerDiagnosis.className).toContain('line-clamp-2');
    expect(trainerDiagnosis.getAttribute('title')).toBe(trainerDiagnosis.textContent);
    expect(within(trainer).getByText('Booking Rate')).toBeInTheDocument();
    expect(within(trainer).getByText('Quality Score')).toBeInTheDocument();
    for (const diagnosis of screen.getAllByTestId(/^action-diagnosis-/)) {
      expect(diagnosis.className).toContain('line-clamp-2');
      expect(diagnosis.getAttribute('title')).toBe(diagnosis.textContent);
      expect(diagnosis.closest('[data-testid^="position-action-"]')?.textContent).toMatch(/Target:/);
    }

    fireEvent.click(screen.getByTestId('back-to-monthly-overview'));
    fireEvent.click(screen.getByTestId('function-card-rcm'));
    expectDrillLink('Open Team');
    expectDrillLink('Open role detail');
    const rcmSupport = screen.getByTestId('support-position-card-rcm-pos-senior-pa');
    const rcmDiagnosis = within(rcmSupport).getByTestId('support-diagnosis-rcm-pos-senior-pa');
    expect(rcmDiagnosis.className).toContain('line-clamp-2');
    expect(within(rcmSupport).getByText('IP Initial Rejection %')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('back-to-monthly-overview'));
    fireEvent.click(screen.getByTestId('function-card-marketing'));
    expectDrillLink('View role');
    const marketing = screen.getByTestId('function-deep-dive-page');
    expect(within(marketing).getByTestId('deep-dive-function-score')).toHaveTextContent('79.6%');
    expect(within(marketing).getAllByText('Below Average').length).toBeGreaterThan(0);
    expect(within(marketing).getAllByText(/Gap/).length).toBeGreaterThan(0);
    expect(within(marketing).getAllByText(/Primary drag:/).length).toBeGreaterThan(0);
    const marketingAction = screen.getByTestId('action-diagnosis-mkt-act-1');
    expect(marketingAction.className).toContain('line-clamp-2');
    expect(marketingAction.closest('article')?.textContent).toMatch(/Social Media Response Time/);

    fireEvent.click(screen.getByTestId('back-to-monthly-overview'));
    fireEvent.click(screen.getByTestId('function-card-call-center'));
    fireEvent.click(screen.getByTestId('agent-team-card-inbound-agents'));
    expect(screen.getByTestId('trend-explorer-diagnosis')).toHaveTextContent(
      'Execution is the primary issue, not the 2.50 min target',
    );
    fireEvent.click(screen.getByTestId('trend-kpi-switcher-Booking'));
    expect(screen.getByTestId('trend-explorer-diagnosis')).toHaveTextContent(
      'Booking Rate target was raised from 46.0% to 65.0% in June',
    );
    expect(screen.getByText(/Deploy live AHT pacing alerts/i)).toBeInTheDocument();

    const maryam = screen.getByTestId('individual-action-card-Maryam Elsayed Mahmoud Eid');
    const abdulrahman = screen.getByTestId('individual-action-card-Abdulrahman Said Sayed Helal');
    const issueOf = (card: HTMLElement) =>
      (within(card).getByText(/Main Issue:/i).parentElement?.textContent ?? '')
        .replace(/Main Issue:\s*/i, '')
        .trim();
    const maryamIssue = issueOf(maryam);
    const abdulrahmanIssue = issueOf(abdulrahman);
    const maryamAction = within(maryam).getByTestId(
      'individual-action-text-Maryam Elsayed Mahmoud Eid',
    ).textContent ?? '';
    const abdulrahmanAction = within(abdulrahman).getByTestId(
      'individual-action-text-Abdulrahman Said Sayed Helal',
    ).textContent ?? '';
    expect(maryamIssue).not.toBe(abdulrahmanIssue);
    expect(maryamAction).not.toContain('Specific issue:');
    expect(abdulrahmanAction).not.toContain('Specific issue:');
    expect(maryamAction).not.toBe(abdulrahmanAction);

    const teamActions = screen.getAllByTestId(/^team-action-card-/);
    expect(teamActions.length).toBeGreaterThan(0);
    for (const card of teamActions) {
      expect(within(card).getByTestId(/^team-action-status-/).textContent?.trim()).toMatch(
        /^(Open|In Progress|Planned|Completed)$/,
      );
      const owner = within(card).getByTestId(/^team-action-owner-/);
      expect(owner.textContent?.trim().length).toBeGreaterThan(0);
      const dueNode = within(card).queryByTestId(/^team-action-due-/);
      if (dueNode) {
        const due = dueNode.textContent?.trim() ?? '';
        expect(/^\d{4}-\d{2}-\d{2}/.test(due) || due === 'No due date').toBe(true);
      }
    }
  });

  it('keeps Presentation Mode on across the review and hides action editing while it is on', () => {
    expect(showPresentationControl(false)).toBe(true);
    expect(showPresentationControl(true)).toBe(false);
    expect(showStoredPlaceholder('No due date', false)).toBe(true);
    expect(showStoredPlaceholder('No due date', true)).toBe(false);
    expect(showStoredPlaceholder('2026-10-18', true)).toBe(true);
    expect(showActionSection(0, false)).toBe(true);
    expect(showActionSection(0, true)).toBe(false);
    expect(showActionSection(2, true)).toBe(true);

    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPreview />
        <LocationProbe />
      </MemoryRouter>,
    );

    const modeSwitch = () => screen.getByRole('switch', { name: 'Presentation Mode' });
    // Presentation Mode is enabled by default when opening Monthly Report.
    expect(modeSwitch()).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByText(/^Presenting$/i)).not.toBeInTheDocument();

    // Toggle Presentation Mode off to verify action editing controls appear.
    fireEvent.click(modeSwitch());
    expect(modeSwitch()).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByText(/^Presenting$/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('function-card-call-center'));
    expect(screen.getByTestId('call-center-deep-dive-page')).toBeInTheDocument();
    expect(modeSwitch()).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(screen.getByTestId('agent-team-card-inbound-agents'));
    expect(screen.getByTestId('team-deep-dive-page')).toBeInTheDocument();
    expect(screen.getByTestId('add-team-action-btn')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Edit' }).length).toBeGreaterThan(0);
    expect(
      screen.getAllByTestId(/^team-action-due-/).some((node) => node.textContent?.trim() === 'No due date'),
    ).toBe(true);
    expect(screen.getByText(/Deploy live AHT pacing alerts/i)).toBeInTheDocument();
    expect(screen.getByTestId('team-deep-dive-score')).toHaveTextContent('92.6%');

    fireEvent.click(screen.getByTestId('back-to-call-center-deep-dive'));
    fireEvent.click(screen.getByTestId('back-to-monthly-overview'));
    fireEvent.click(screen.getByTestId('function-card-marketing'));
    expect(screen.getByTestId('function-deep-dive-page')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('dragging-roles-next'));
    fireEvent.click(screen.getByTestId('dragging-roles-next'));
    fireEvent.click(screen.getByTestId('role-card-graphic-designer'));
    expect(screen.getByTestId('role-detail-page')).toBeInTheDocument();
    expect(screen.getByText('Add Corrective Action')).toBeInTheDocument();
    expect(screen.getByTestId('role-action-form')).toBeInTheDocument();
    const savedRoleAction = screen.getAllByTestId(/^role-action-/)[0]?.textContent ?? '';
    expect(savedRoleAction.trim().length).toBeGreaterThan(0);
    expect(savedRoleAction).toContain('Suggested action — not saved');
    expect(screen.queryByRole('button', { name: /export pptx/i })).not.toBeInTheDocument();

    fireEvent.click(modeSwitch());
    expect(modeSwitch()).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByText(/^Presenting$/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId('role-action-form')).not.toBeInTheDocument();
    expect(screen.queryByText('Add Corrective Action')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Generate AI recommendation/i })).not.toBeInTheDocument();
    expect(screen.getAllByTestId(/^role-action-/)[0]?.textContent).toBe(
      savedRoleAction.replace(/(?:Suggest\s*action|Suggest|AI\s*Draft|AI)(?:Save)?Edit(?:Delete)?/g, ''),
    );

    const expectPresenting = () => {
      expect(modeSwitch()).toHaveAttribute('aria-checked', 'true');
      expect(screen.queryByText(/^Presenting$/i)).not.toBeInTheDocument();
    };

    fireEvent.click(screen.getByTestId('breadcrumb-function'));
    expect(screen.getByTestId('function-deep-dive-page')).toBeInTheDocument();
    expectPresenting();
    expect(screen.getByTestId('deep-dive-function-score')).toHaveTextContent('79.6%');

    fireEvent.click(screen.getByTestId('back-to-monthly-overview'));
    fireEvent.click(screen.getByTestId('function-card-call-center'));
    expect(screen.getByTestId('call-center-deep-dive-page')).toBeInTheDocument();
    expectPresenting();

    fireEvent.click(screen.getByTestId('agent-team-card-inbound-agents'));
    expect(screen.getByTestId('team-deep-dive-page')).toBeInTheDocument();
    expectPresenting();
    expect(screen.queryByTestId('add-team-action-btn')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByText('No due date')).not.toBeInTheDocument();
    expect(screen.queryByText(/customize & save/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Deploy live AHT pacing alerts/i)).toBeInTheDocument();
    expect(screen.getAllByTestId(/^team-action-status-/).length).toBeGreaterThan(0);
    expect(
      screen.getAllByTestId(/^team-action-owner-/).every((node) => (node.textContent?.trim().length ?? 0) > 0),
    ).toBe(true);
    expect(screen.getByTestId('team-deep-dive-score')).toHaveTextContent('92.6%');

    fireEvent.click(screen.getByTestId('back-to-call-center-deep-dive'));
    fireEvent.click(screen.getByTestId('back-to-monthly-overview'));
    fireEvent.click(screen.getByTestId('function-card-marketing'));
    expectPresenting();
    fireEvent.click(screen.getByTestId('dragging-roles-next'));
    fireEvent.click(screen.getByTestId('dragging-roles-next'));
    fireEvent.click(screen.getByTestId('role-card-graphic-designer'));
    expect(screen.getByTestId('role-detail-page')).toBeInTheDocument();
    expectPresenting();
    expect(screen.queryByTestId('role-action-form')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Generate AI recommendation/i })).not.toBeInTheDocument();
    expect(screen.queryByText('No corrective actions recorded for this role yet.')).not.toBeInTheDocument();
    expect(screen.getAllByTestId(/^role-action-/)[0]?.textContent).toBe(
      savedRoleAction.replace(/(?:Suggest\s*action|Suggest|AI\s*Draft|AI)(?:Save)?Edit(?:Delete)?/g, ''),
    );

    fireEvent.click(modeSwitch());
    expect(modeSwitch()).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByText(/^Presenting$/i)).not.toBeInTheDocument();
    expect(screen.getByText('Add Corrective Action')).toBeInTheDocument();
    expect(screen.getByTestId('role-action-form')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Edit' }).length).toBeGreaterThan(0);

    fireEvent.click(within(screen.getByTestId('role-detail-breadcrumb')).getByRole('button', { name: 'Executive Summary' }));
    expect(screen.getByTestId('monthly-overview-page')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Executive Summary' })).toBeInTheDocument();
    expect(screen.getByTestId('overall-score-value')).toHaveTextContent('86.6%');
    expect(modeSwitch()).toHaveAttribute('aria-checked', 'false');
  }, 15000);

  it('uses the UAE overview and does not reuse Egypt people when the region switches', () => {
    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPreview />
        <LocationProbe />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTestId('region-uae'));
    expect(screen.getByTestId('location-probe')).toHaveTextContent('region=uae');
    expect(screen.getByTestId('header-region-badge')).toHaveTextContent('UAE Region');
    expect(screen.getByTestId('overall-score-value')).toHaveTextContent('91.8%');
    expect(screen.getByTestId('function-card-csr')).toBeInTheDocument();
    expect(screen.queryByTestId('function-card-call-center')).not.toBeInTheDocument();
    expect(screen.queryByText(/Maryam Elsayed/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Coding EGY/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('function-card-csr'));
    expect(screen.getByTestId('function-deep-dive-page')).toBeInTheDocument();
    expect(screen.getByTestId('deep-dive-empty-state')).toBeInTheDocument();
    expect(screen.getByText(/No measured CSR rows for UAE Region in/)).toBeInTheDocument();
    expect(screen.queryByTestId('deep-dive-function-score')).not.toBeInTheDocument();
    expect(screen.queryByText(/Nourshan/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Maryam Elsayed/i)).not.toBeInTheDocument();
  });

  it('shows both regions in the All view, rolling UAE Qlty&Case-Mngt under RCM, and docks the filter in the toolbar', () => {
    monthlyTestState.catalog!.data.teams.push(
      { team: 'Qlty&Case-Mngt', region: 'UAE', functions: ['RCM'], performance_levels: ['Employee'] },
    );
    const qltyKpis = [
      { kpi_key: 'quality_errors_rate', label: 'Quality Errors Rate', actual_value: 0.02, target_value: 0.05, unit: '%', direction: 'lower_better', weight_applied: 0.5, achievement_ratio: 1, contribution: 0.5, evaluation_pinned: true },
      { kpi_key: 'tat', label: 'TAT compliance %', actual_value: 0.95, target_value: 0.9, unit: '%', direction: 'higher_better', weight_applied: 0.5, achievement_ratio: 1, contribution: 0.5, evaluation_pinned: true },
    ];
    monthlyTestState.summary = {
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      data: [
        {
          identity: { employee_id: 'UAE7001', name: 'Aisha Rahman', team: 'Qlty&Case-Mngt', month: 'October', position: 'Quality Specialist' },
          region: 'UAE',
          year: 2026,
          position: 'Quality Specialist',
          performance_level: 'Employee',
          raw_data: {},
          evaluation: { score: 0.85, grade: 'B' },
          kpi_values: qltyKpis,
        },
        {
          identity: { employee_id: 'UAE7002', name: 'Omar Khalid', team: 'Qlty&Case-Mngt', month: 'October', position: 'Case Manager' },
          region: 'UAE',
          year: 2026,
          position: 'Case Manager',
          performance_level: 'Employee',
          raw_data: {},
          evaluation: { score: 0.9, grade: 'A' },
          kpi_values: qltyKpis,
        },
        {
          identity: { employee_id: 'SGHD70110', name: 'Karim Adel', team: 'Coding EGY', month: 'October', position: 'Coder' },
          region: 'EGY',
          year: 2026,
          position: 'Coder',
          performance_level: 'Employee',
          raw_data: {},
          evaluation: { score: 0.65, grade: 'E' },
          kpi_values: [
            { kpi_key: 'quality_errors_rate', label: 'Quality Errors Rate', actual_value: 0.08, target_value: 0.05, unit: '%', direction: 'lower_better', weight_applied: 0.5, achievement_ratio: 0.62, contribution: 0.31, evaluation_pinned: true },
            { kpi_key: 'tat', label: 'TAT compliance %', actual_value: 0.8, target_value: 0.9, unit: '%', direction: 'higher_better', weight_applied: 0.5, achievement_ratio: 0.89, contribution: 0.44, evaluation_pinned: true },
          ],
        },
      ],
    };

    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPresentationView />
        <LocationProbe />
      </MemoryRouter>,
    );

    // Default selection is All regions when both regions are present, showing both regions and Region Performance Share.
    expect(screen.getByTestId('region-all')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('header-region-badge')).toHaveTextContent('All regions');
    expect(screen.getByTestId('function-card-rcm')).toBeInTheDocument();
    expect(screen.getByTestId('function-card-rcm')).toHaveTextContent(/Quality and Case Management/i);
    expect(screen.queryByTestId('function-card-quality-case-management')).not.toBeInTheDocument();

    const regionShare = screen.getByTestId('monthly-region-performance-share');
    expect(within(regionShare).getByRole('heading', { name: 'Region Performance Share' })).toBeInTheDocument();
    expect(within(regionShare).getByTestId('monthly-region-share-card-egy')).toBeInTheDocument();
    expect(within(regionShare).getByTestId('monthly-region-share-card-uae')).toBeInTheDocument();
    expect(within(regionShare).getByText(/gap share:/i)).toBeInTheDocument();
    expect(regionShare).toHaveTextContent(/UAE gap share:\s*85% of the overall -77\.7% company gap from 67% of evaluated headcount\./i);

    const teamsAtRisk = screen.getByRole('table', { name: 'Teams at Risk (Summary)' });
    expect(within(teamsAtRisk).getByRole('columnheader', { name: 'Team & Scope' })).toBeInTheDocument();
    expect(within(teamsAtRisk).getByRole('columnheader', { name: 'Score & Grade' })).toBeInTheDocument();
    expect(within(teamsAtRisk).getByRole('columnheader', { name: 'Gap Share' })).toBeInTheDocument();
    expect(within(teamsAtRisk).getByRole('columnheader', { name: 'Primary Bottleneck KPI' })).toBeInTheDocument();
    expect(within(teamsAtRisk).getByRole('columnheader', { name: 'Status' })).toBeInTheDocument();
    expect(within(teamsAtRisk).getAllByText(/% of gap/i).length).toBeGreaterThan(0);
    expect(within(teamsAtRisk).getAllByText('Critical <70%').length).toBeGreaterThan(0);

    // The filter trigger is docked inside the bottom control bar, not in the top header or floating.
    const header = screen.getByRole('banner', { name: 'Executive Summary Header' });
    const bar = screen.getByTestId('presentation-control-bar');
    expect(within(header).queryByRole('button', { name: /Executive filters/ })).not.toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: /Executive filters/ })).toBeInTheDocument();
    expect(document.querySelector('.responsive-filter-docked--in-bar')).not.toBeNull();
    expect(document.querySelector('.responsive-filter-launcher')).toBeNull();

    // Clicking a Region Performance Share card focuses that region and hides the multi-region split.
    fireEvent.click(within(regionShare).getByTestId('monthly-region-share-card-egy'));
    expect(screen.getByTestId('location-probe')).toHaveTextContent('region=egy');
    expect(screen.getByTestId('header-region-badge')).toHaveTextContent('Offshore Egypt');
    expect(screen.queryByTestId('monthly-region-performance-share')).not.toBeInTheDocument();
    expect(screen.getByTestId('function-card-rcm')).not.toHaveTextContent(/Quality and Case Management/i);

    // Switch back to All regions from the tab.
    fireEvent.click(screen.getByTestId('region-all'));
    expect(screen.getByTestId('location-probe')).toHaveTextContent('region=all');
    expect(screen.getByTestId('header-region-badge')).toHaveTextContent('All regions');
    expect(screen.getByTestId('function-card-rcm')).toBeInTheDocument();
    expect(screen.getByTestId('function-card-rcm')).toHaveTextContent(/Quality and Case Management/i);
    expect(screen.getByTestId('monthly-region-performance-share')).toBeInTheDocument();

    // The docked panel opens from the bottom bar and offers Region, Reporting month, and Function.
    fireEvent.click(within(bar).getByRole('button', { name: /Executive filters/ }));
    const dialog = screen.getByRole('dialog', { name: 'Executive filters' });
    expect(dialog).toBeInTheDocument();
    const regionSelect = within(dialog).getByLabelText('Region') as HTMLSelectElement;
    expect(regionSelect.value).toBe('ALL');
    expect(within(dialog).getByLabelText('Reporting month')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Function')).toBeInTheDocument();

    // Focusing UAE narrows RCM to UAE Quality and Case Management.
    fireEvent.change(regionSelect, { target: { value: 'UAE' } });
    expect(screen.getByTestId('location-probe')).toHaveTextContent('region=uae');
    expect(screen.getByTestId('function-card-rcm')).toBeInTheDocument();
    expect(screen.getByTestId('function-card-rcm')).toHaveTextContent(/Quality and Case Management/i);

    // Back to All, opening RCM Deep Dive includes Quality and Case Management.
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    fireEvent.click(screen.getByTestId('region-all'));
    fireEvent.click(screen.getByTestId('function-card-rcm'));
    expect(screen.getByRole('heading', { name: 'RCM Deep Dive' })).toBeInTheDocument();
    expect(screen.getAllByText(/Quality and Case Management/).length).toBeGreaterThan(0);
  });

  it('steps from the control bar and saves agenda and notes for the region and month', () => {
    monthlyTestState.role = 'Admin';
    const { unmount } = render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPreview />
        <LocationProbe />
      </MemoryRouter>,
    );

    const bar = screen.getByTestId('presentation-control-bar');
    expect(bar).toBeInTheDocument();
    expect(within(bar).getByTestId('presentation-month')).toHaveTextContent(/^Sep$/);
    expect(within(bar).queryByText('Presentation Mode')).not.toBeInTheDocument();
    fireEvent.click(within(bar).getByTestId('presentation-month'));
    expect(screen.getByRole('option', { name: 'September 2026' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('option', { name: 'September 2026' })).toHaveTextContent('Sep');
    expect(screen.getAllByRole('switch', { name: 'Presentation Mode' })).toHaveLength(1);
    expect(within(bar).getByRole('switch', { name: 'Presentation Mode' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Previous' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
    const filterBtn = within(bar).getByRole('button', { name: /Executive filters/ });
    const barOrder = [
      within(bar).getByTestId('presentation-month'),
      filterBtn,
      within(bar).getByTestId('presentation-mode-switch'),
      within(bar).getByTestId('presentation-menu-toggle'),
      within(bar).getByTestId('presentation-agenda'),
      within(bar).getByTestId('presentation-notes'),
      within(bar).getByTestId('presentation-compliance'),
    ];
    for (let i = 1; i < barOrder.length; i += 1) {
      expect(barOrder[i - 1].compareDocumentPosition(barOrder[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }

    const menuToggle = screen.getByTestId('presentation-menu-toggle');
    expect(menuToggle).toHaveAttribute('aria-expanded', 'true');
    expect(menuToggle.querySelector('svg')).not.toHaveClass('rotate-45');
    fireEvent.click(menuToggle);
    expect(menuToggle).toHaveAttribute('aria-expanded', 'false');
    expect(bar).toHaveAttribute('data-collapsed', 'true');
    expect(bar.className).toContain('bg-transparent');
    expect(bar.className).toContain('border-0');
    expect(bar.className).toContain('pointer-events-none');
    expect(menuToggle.querySelector('svg')).toHaveClass('rotate-45');
    expect(within(bar).getByTestId('presentation-month')).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(menuToggle);
    expect(menuToggle).toHaveAttribute('aria-expanded', 'true');
    expect(bar).toHaveAttribute('data-collapsed', 'false');
    expect(bar.className).toContain('bg-white/95');
    expect(bar.className).not.toContain('pointer-events-none');

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByTestId('location-probe').textContent).toContain('deepDive=rcm');
    expect(screen.getByRole('heading', { name: 'RCM Deep Dive' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByTestId('location-probe').textContent).not.toContain('deepDive');
    expect(screen.getByTestId('monthly-overview-page')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('presentation-agenda'));
    fireEvent.change(screen.getByTestId('presentation-agenda-text'), {
      target: { value: 'Open with RCM.' },
    });
    fireEvent.click(screen.getByTestId('presentation-agenda-save'));
    expect(localStorage.getItem('pms-monthly-pad:EGY:2026-09:agenda')).toBe('Open with RCM.');

    fireEvent.change(screen.getByTestId('presentation-agenda-text'), {
      target: { value: 'Unsaved visit note' },
    });
    fireEvent.click(screen.getByTestId('presentation-agenda-pad-close'));
    expect(localStorage.getItem('pms-monthly-pad:EGY:2026-09:agenda')).toBe('Open with RCM.');
    fireEvent.click(screen.getByTestId('presentation-agenda'));
    expect(screen.getByTestId('presentation-agenda-text')).toHaveValue('Unsaved visit note');

    fireEvent.click(screen.getByTestId('presentation-notes'));
    expect(screen.getByTestId('presentation-notes-strikeThrough')).toBeInTheDocument();
    expect(screen.getByTestId('presentation-notes-bullets')).toBeInTheDocument();
    expect(screen.getByTestId('presentation-notes-numbers')).toBeInTheDocument();
    expect(screen.getByTestId('presentation-notes-clear')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Text color' }).querySelectorAll('button')).toHaveLength(6);
    expect(screen.getByRole('group', { name: 'Highlight' }).querySelectorAll('button')).toHaveLength(5);
    fireEvent.click(screen.getByTestId('presentation-notes-paper-blue'));
    expect(screen.getByTestId('presentation-notes-pad')).toHaveStyle({ backgroundColor: '#e0f2fe' });
    const notes = screen.getByTestId('presentation-notes-text');
    notes.innerHTML = '<span style="color: #1d4ed8; position: absolute">Follow up owners</span><script>bad</script>';
    fireEvent.input(notes);
    fireEvent.click(screen.getByTestId('presentation-notes-save'));
    const storedNotes = localStorage.getItem('pms-monthly-pad:EGY:2026-09:notes') ?? '';
    expect(storedNotes).toContain('Follow up owners');
    expect(storedNotes).toContain('color: #1d4ed8');
    expect(storedNotes).not.toContain('position');
    expect(storedNotes).not.toContain('script');
    expect(localStorage.getItem('pms-monthly-pad:EGY:2026-09:notes-paper')).toBe('blue');

    unmount();
    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPreview />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByTestId('presentation-agenda'));
    expect(screen.getByTestId('presentation-agenda-text')).toHaveValue('Open with RCM.');
    fireEvent.click(screen.getByTestId('presentation-notes'));
    expect(screen.getByTestId('presentation-notes-text').textContent).toContain('Follow up owners');
    expect(screen.getByTestId('presentation-notes-pad')).toHaveStyle({ backgroundColor: '#e0f2fe' });
    expect(screen.getByTestId('presentation-notes-paper-blue')).toHaveAttribute('aria-pressed', 'true');
  });

  it.each(['Admin', 'Performance Team'])('lets %s open and edit Data Compliance', (role) => {
    monthlyTestState.role = role;
    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPreview />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTestId('presentation-compliance'));
    expect(screen.getByRole('dialog', { name: 'Data Compliance' })).toBeInTheDocument();
    const chart = screen.getByTestId('presentation-compliance-chart');
    expect(within(chart).getByText('Department Completion')).toBeInTheDocument();
    expect(within(chart).getByText('Call Center')).toBeInTheDocument();
    expect(within(chart).getByText('RCM')).toBeInTheDocument();
    expect(within(chart).queryByText('CSR')).not.toBeInTheDocument();
    expect(within(chart).queryByText('Quality')).not.toBeInTheDocument();

    fireEvent.click(chart);
    fireEvent.change(screen.getByTestId('compliance-done-rcm'), { target: { value: '19' } });
    fireEvent.change(screen.getByTestId('compliance-total-rcm'), { target: { value: '20' } });
    fireEvent.click(screen.getByText('Department'));

    const updated = screen.getByTestId('presentation-compliance-chart');
    expect(within(updated).getByText('19/20')).toBeInTheDocument();
    expect(within(updated).getByText('95%')).toBeInTheDocument();
    expect(updated.querySelector('[data-grade="A"]')).toHaveStyle({ background: 'var(--pms-grade-a-gauge)' });
    expect(localStorage.getItem('pms-monthly-pad:EGY:2026-09:compliance')).toContain('"rcm"');

    fireEvent.click(screen.getByTestId('region-uae'));
    const uaeChart = screen.getByTestId('presentation-compliance-chart');
    expect(within(uaeChart).getByText('CSR')).toBeInTheDocument();
    expect(within(uaeChart).getByText('Pharmacy')).toBeInTheDocument();
    expect(within(uaeChart).queryByText('Call Center')).not.toBeInTheDocument();
    expect(within(uaeChart).queryByText('19/20')).not.toBeInTheDocument();
    expect(localStorage.getItem('pms-monthly-pad:EGY:2026-09:compliance')).toContain('"rcm"');
  });

  it.each([
    'General Manager', 'Manager', 'Executive', 'Viewer', 'Regional Manager',
    'Branch Director', 'Function Director', 'Function Viewer', 'Employee', 'Agent',
  ])('keeps Data Compliance out of the dock for %s', (role) => {
    monthlyTestState.role = role;
    monthlyTestState.currentUser!.accessible_functions = ['Marketing'];
    monthlyTestState.currentUser!.accessible_branches = ['dubai'];
    render(
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPreview />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('presentation-control-bar')).toBeInTheDocument();
    expect(screen.getByTestId('presentation-agenda')).toBeInTheDocument();
    expect(screen.getByTestId('presentation-notes')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Data Compliance' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Data Compliance' })).not.toBeInTheDocument();
  });

  it('closes Data Compliance if the authorized role changes while it is open', () => {
    monthlyTestState.role = 'Admin';
    const view = () => (
      <MemoryRouter initialEntries={['/monthly-presentation']}>
        <MonthlyPreview />
      </MemoryRouter>
    );
    const { rerender } = render(view());
    fireEvent.click(screen.getByRole('button', { name: 'Data Compliance' }));
    expect(screen.getByRole('dialog', { name: 'Data Compliance' })).toBeInTheDocument();

    monthlyTestState.role = 'General Manager';
    rerender(view());
    expect(screen.queryByRole('button', { name: 'Data Compliance' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Data Compliance' })).not.toBeInTheDocument();

    monthlyTestState.role = 'Performance Team';
    rerender(view());
    expect(screen.getByRole('button', { name: 'Data Compliance' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog', { name: 'Data Compliance' })).not.toBeInTheDocument();
  });

  it('unifies Egypt Re-Submission aliases, switches between Egypt and UAE on the shared route, and supports legacy URLs', () => {
    monthlyTestState.catalog!.data.teams.push(
      { team: 'Resubmission', region: 'EGY', functions: ['RCM'], performance_levels: ['Employee'] },
      { team: 'Re-Submission EGY', region: 'EGY', functions: ['RCM'], performance_levels: ['Employee'] },
      { team: 'Re-Submission', region: 'UAE', functions: ['RCM'], performance_levels: ['Employee'] },
    );
    monthlyTestState.summary = {
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      data: [
        {
          identity: { employee_id: 'SGHD70104', name: 'Esraa Ahmed Helmy', team: 'Resubmission', month: 'September', position: 'Resubmission Analyst' },
          region: 'EGY',
          year: 2026,
          position: 'Resubmission Analyst',
          performance_level: 'Employee',
          raw_data: {},
          evaluation: { score: 0.65, grade: 'E' },
          kpi_values: [
            { kpi_key: 'egy_resubmission_quality_errors', label: 'Quality Errors Rate', actual_value: 0.1, target_value: 0.05, unit: '%', direction: 'lower_better', weight_applied: 0.5, achievement_ratio: 0.5, contribution: 0.25, evaluation_pinned: true },
            { kpi_key: 'egy_resubmission_tat', label: 'TAT', actual_value: 0.8, target_value: 1, unit: '%', direction: 'higher_better', weight_applied: 0.5, achievement_ratio: 0.8, contribution: 0.4, evaluation_pinned: true },
          ],
        },
        {
          identity: { employee_id: 'SGHD70105', name: 'Mona Adel', team: 'Re-Submission EGY', month: 'September', position: 'Resubmission Analyst' },
          region: 'EGY',
          year: 2026,
          position: 'Resubmission Analyst',
          performance_level: 'Employee',
          raw_data: {},
          evaluation: { score: 1.0, grade: 'A' },
          kpi_values: [
            { kpi_key: 'egy_resubmission_quality_errors', label: 'Quality Errors Rate', actual_value: 0.05, target_value: 0.05, unit: '%', direction: 'lower_better', weight_applied: 0.5, achievement_ratio: 1, contribution: 0.5, evaluation_pinned: true },
            { kpi_key: 'egy_resubmission_tat', label: 'TAT', actual_value: 1, target_value: 1, unit: '%', direction: 'higher_better', weight_applied: 0.5, achievement_ratio: 1, contribution: 0.5, evaluation_pinned: true },
          ],
        },
        {
          identity: { employee_id: 'UAE9001', name: 'Fatima Al-Mansoori', team: 'Re-Submission', month: 'September' },
          region: 'UAE',
          year: 2026,
          performance_level: 'Employee',
          raw_data: {
            'FinalErrorsClaims(RaisedbyQualitySameMonth)': '1',
            QltySamples: '50',
            'A.QualityErrorsRate': '0.02',
            'T.QualityErrorsRate': '0.05',
            'RejectedClaims3MonthsPrevious(byInsurance)': '5',
            RemittanceAmount: '100',
            'A.RejectionRateAfterRe-Submission': '0.05',
            'T.RejectionRateAfterRe-Submission': '0.10',
            'TotalSubmittedWithin(TAT)': '95',
            Allocatedclaims: '100',
            'A.TAT': '0.95',
            'T.TAT': '0.90',
          },
          evaluation: { score: 0.96, grade: 'A' },
          kpi_values: [
            { kpi_key: 'quality_errors_rate', label: 'Quality Errors Rate', actual_value: 0.02, target_value: 0.05, unit: '%', direction: 'lower_better', weight_applied: 0.2, achievement_ratio: 1, contribution: 0.2, evaluation_pinned: true },
            { kpi_key: 'rejection_rate_after_resubmission', label: 'Rejection Rate After Re-Submission', actual_value: 0.05, target_value: 0.1, unit: '%', direction: 'lower_better', weight_applied: 0.5, achievement_ratio: 1, contribution: 0.5, evaluation_pinned: true },
            { kpi_key: 'tat', label: 'TAT compliance %', actual_value: 0.95, target_value: 0.9, unit: '%', direction: 'higher_better', weight_applied: 0.3, achievement_ratio: 1, contribution: 0.3, evaluation_pinned: true },
          ],
        },
      ],
    };

    const { unmount } = render(
      <MemoryRouter initialEntries={['/monthly-presentation?region=egy&deepDive=rcm&team=re-submission&period=2026-09']}>
        <MonthlyPresentationView />
        <LocationProbe />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('team-deep-dive-page')).toBeInTheDocument();
    expect(within(screen.getByTestId('team-deep-dive-breadcrumb')).getByText('Re-Submission')).toBeInTheDocument();
    expect(screen.getByTestId('team-deep-dive-score')).toHaveTextContent('78.3%');
    expect(screen.getAllByText('Esraa Ahmed Helmy').length).toBeGreaterThan(0);

    // Switch region to UAE on the shared route
    fireEvent.click(screen.getByTestId('region-uae'));
    expect(screen.getByTestId('location-probe').textContent).toContain('region=uae');
    expect(screen.getByTestId('location-probe').textContent).toContain('team=re-submission');
    expect(screen.getByTestId('team-deep-dive-score')).toHaveTextContent('100.0%');
    expect(screen.queryByText('Esraa Ahmed Helmy')).not.toBeInTheDocument();
    unmount();

    // Legacy URLs (?team=resubmission and ?team=re-submission-egy) open Egypt Re-Submission
    const legacy = render(
      <MemoryRouter initialEntries={['/monthly-presentation?region=egy&deepDive=rcm&team=re-submission-egy&period=2026-09']}>
        <MonthlyPresentationView />
        <LocationProbe />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('team-deep-dive-page')).toBeInTheDocument();
    expect(screen.getByTestId('team-deep-dive-score')).toHaveTextContent('78.3%');
    legacy.unmount();
  });

  it('opens Call Center support position role details (Trainer, Quality Specialist) in production mode without explicitPreview', async () => {
    monthlyTestState.catalog!.data.teams = [
      { team: 'Inbound', region: 'EGY', functions: ['Call Center'], performance_levels: ['Employee'] },
      { team: 'Outbound', region: 'EGY', functions: ['Call Center'], performance_levels: ['Employee'] },
      { team: 'Call Center', region: 'EGY', functions: ['Call Center'], performance_levels: ['Employee'] },
    ];
    monthlyTestState.catalog!.data.periods = [
      { year: 2026, month: 'September', key: '2026-09' },
    ];
    monthlyTestState.catalog!.data.months = ['September'];
    monthlyTestState.summary = {
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      data: [
        {
          identity: { employee_id: 'SGHD70117', name: 'Hagar Ahmed Amin Diab', team: 'Call Center', month: 'September', position: 'Call Center trainer' },
          region: 'EGY',
          year: 2026,
          position: 'Call Center trainer',
          performance_level: 'Employee',
          raw_data: { Position: 'Call Center trainer' },
          evaluation: { score: 1.0, grade: 'A' },
          kpi_values: [],
        },
        {
          identity: { employee_id: 'SGHD70138', name: 'Fahmy Sabry El-Saadany', team: 'Call Center', month: 'September', position: 'Quality Assurance' },
          region: 'EGY',
          year: 2026,
          position: 'Quality Assurance',
          performance_level: 'Employee',
          raw_data: { Position: 'Quality Assurance' },
          evaluation: { score: 0.844, grade: 'C' },
          kpi_values: [],
        },
        {
          identity: { employee_id: 'SGHD70070', name: 'Adham Sameh Abdallah Arafa', team: 'Call Center', month: 'September', position: 'Inbound Team Leader' },
          region: 'EGY',
          year: 2026,
          position: 'Inbound Team Leader',
          performance_level: 'Employee',
          raw_data: { Position: 'Inbound Team Leader' },
          evaluation: { score: 0.934, grade: 'B' },
          kpi_values: [],
        },
        {
          identity: { employee_id: 'SGHD70001', name: 'Agent One', team: 'Inbound', month: 'September' },
          region: 'EGY',
          year: 2026,
          performance_level: 'Employee',
          raw_data: {},
          evaluation: { score: 0.92, grade: 'B' },
          kpi_values: [],
        },
      ],
    };

    // 1. Navigate to Trainer role detail in production mode (no explicitPreview data prop)
    const trainerRender = render(
      <MemoryRouter initialEntries={['/monthly-presentation?region=egy&deepDive=call-center&role=trainer&period=2026-09']}>
        <MonthlyPresentationView />
        <LocationProbe />
      </MemoryRouter>,
    );
    expect(trainerRender.queryByText(/No performance data/i)).not.toBeInTheDocument();
    expect(trainerRender.getByTestId('role-detail-page')).toBeInTheDocument();
    expect(trainerRender.getByRole('heading', { name: 'Trainer' })).toBeInTheDocument();
    expect(trainerRender.getAllByText('Hagar Ahmed Amin Diab').length).toBeGreaterThan(0);
    expect(trainerRender.getByTestId('role-detail-score')).toHaveTextContent('100.0%');
    trainerRender.unmount();

    // 2. Navigate to Quality Specialist role detail
    const qaRender = render(
      <MemoryRouter initialEntries={['/monthly-presentation?region=egy&deepDive=call-center&role=quality-specialist&period=2026-09']}>
        <MonthlyPresentationView />
        <LocationProbe />
      </MemoryRouter>,
    );
    expect(qaRender.queryByText(/No performance data/i)).not.toBeInTheDocument();
    expect(qaRender.getByTestId('role-detail-page')).toBeInTheDocument();
    expect(qaRender.getByRole('heading', { name: 'Quality Specialist' })).toBeInTheDocument();
    expect(qaRender.getAllByText('Fahmy Sabry El-Saadany').length).toBeGreaterThan(0);
    expect(qaRender.getByTestId('role-detail-score')).toHaveTextContent('84.4%');
    qaRender.unmount();
  });

  it('fetches /api/team-actions/plan-items only once (no infinite re-render loop) when viewing Team Deep Dive', async () => {
    const planItemsSpy = vi
      .spyOn(apiClientModule, 'apiFetch')
      .mockResolvedValue({ success: true, data: [] });

    try {
      monthlyTestState.summary = {
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
        data: [
          {
            identity: { employee_id: 'SGHD70001', name: 'Agent One', team: 'Inbound', month: 'September' },
            region: 'EGY',
            year: 2026,
            performance_level: 'Employee',
            raw_data: {},
            evaluation: { score: 0.88, grade: 'C' },
            kpi_values: [],
          },
        ],
      };

      const view = render(
        <MemoryRouter initialEntries={['/monthly-presentation?region=egy&deepDive=call-center&team=inbound&period=2026-09']}>
          <MonthlyPresentationView />
          <LocationProbe />
        </MemoryRouter>,
      );

      expect(view.getByTestId('team-deep-dive-page')).toBeInTheDocument();

      await waitFor(() => {
        const planItemCalls = planItemsSpy.mock.calls.filter(([url]) =>
          String(url).startsWith('/api/team-actions/plan-items'),
        );
        expect(planItemCalls).toHaveLength(1);
      });

      // Allow any microtasks/re-renders triggered by setTeamPlanItemsByScope to settle and verify no extra fetches occur
      await new Promise((resolve) => setTimeout(resolve, 50));
      const finalPlanItemCalls = planItemsSpy.mock.calls.filter(([url]) =>
        String(url).startsWith('/api/team-actions/plan-items'),
      );
      expect(finalPlanItemCalls).toHaveLength(1);
      view.unmount();
    } finally {
      planItemsSpy.mockRestore();
    }
  });

  it('filters the monthly report by Branch from Monthly filters, supports clearing, and recovers from empty branch states', () => {
    monthlyTestState.catalog = {
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        periods: [{ year: 2026, month: 'October', key: '2026-10' }],
        months: ['October'],
        scopes: [],
        teams: [
          { team: 'Coding', region: 'UAE', functions: ['RCM'], performance_levels: ['Employee'] },
          { team: 'CSR', region: 'UAE', functions: ['CSR'], performance_levels: ['Employee'] },
        ],
        authorized_functions: ['RCM', 'CSR'],
      },
    };
    monthlyTestState.summary = {
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      data: [
        {
          identity: { employee_id: 'U-DXB-1', name: 'Dubai Coder', team: 'Coding', month: 'October' },
          region: 'UAE',
          branch_key: 'dubai',
          year: 2026,
          performance_level: 'Employee',
          raw_data: { Branch: 'Dubai' },
          evaluation: { score: 0.92, grade: 'B' },
          kpi_values: [],
        },
        {
          identity: { employee_id: 'U-AJM-1', name: 'Ajman CSR', team: 'CSR', month: 'October' },
          region: 'UAE',
          branch_key: 'ajman',
          year: 2026,
          performance_level: 'Employee',
          raw_data: { Branch: 'Ajman' },
          evaluation: { score: 0.64, grade: 'E' },
          kpi_values: [],
        },
      ],
    };

    render(
      <MemoryRouter initialEntries={['/monthly-presentation?region=uae&period=2026-10']}>
        <MonthlyPresentationView />
        <LocationProbe />
      </MemoryRouter>,
    );

    // Unfiltered: both RCM (Dubai) and CSR (Ajman) appear.
    expect(screen.getByTestId('function-card-rcm')).toBeInTheDocument();
    expect(screen.getByTestId('function-card-csr')).toBeInTheDocument();
    expect(screen.queryByTestId('header-branch-badge')).not.toBeInTheDocument();

    // Open Monthly filters dialog and choose Dubai branch.
    const bar = screen.getByTestId('presentation-control-bar');
    fireEvent.click(within(bar).getByRole('button', { name: /Executive filters/ }));
    const dialog = screen.getByRole('dialog', { name: 'Executive filters' });
    const branchSelect = within(dialog).getByLabelText('Branch') as HTMLSelectElement;
    expect(branchSelect.value).toBe('');
    expect(Array.from(branchSelect.options).map((o) => o.text)).toEqual([
      'All branches',
      'Dubai',
      'Sharjah (Sharqa)',
      'Ajman',
      'Clinics',
    ]);

    fireEvent.change(branchSelect, { target: { value: 'dubai' } });
    expect(screen.getByTestId('location-probe')).toHaveTextContent('branch=dubai');
    expect(screen.getByTestId('header-branch-badge')).toHaveTextContent('Dubai');
    expect(screen.getByTestId('active-branch-pill')).toHaveTextContent('Branch: Dubai');
    expect(screen.getByTestId('function-card-rcm')).toBeInTheDocument();
    expect(screen.queryByTestId('function-card-csr')).not.toBeInTheDocument();

    // Selecting a branch with no data shows an empty state with a Branch selector to recover.
    fireEvent.change(branchSelect, { target: { value: 'clinics' } });
    expect(screen.getByTestId('monthly-no-data')).toHaveTextContent('No performance data for Clinics in October 2026');
    const emptyBranchSelect = within(screen.getByTestId('monthly-no-data')).getByLabelText('Branch') as HTMLSelectElement;
    expect(emptyBranchSelect.value).toBe('clinics');

    // Recover by clearing back to All branches from the empty-state Branch dropdown.
    fireEvent.change(emptyBranchSelect, { target: { value: '' } });
    expect(screen.getByTestId('location-probe').textContent).not.toContain('branch=');
    expect(screen.getByTestId('function-card-rcm')).toBeInTheDocument();
    expect(screen.getByTestId('function-card-csr')).toBeInTheDocument();

    // Selecting Ajman and clicking the active branch pill clear button restores all branches.
    fireEvent.click(within(screen.getByTestId('presentation-control-bar')).getByRole('button', { name: /Executive filters/ }));
    fireEvent.change(within(screen.getByRole('dialog', { name: 'Executive filters' })).getByLabelText('Branch'), {
      target: { value: 'ajman' },
    });
    expect(screen.queryByTestId('function-card-rcm')).not.toBeInTheDocument();
    expect(screen.getByTestId('function-card-csr')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear Ajman branch filter' }));
    expect(screen.getByTestId('function-card-rcm')).toBeInTheDocument();
    expect(screen.getByTestId('function-card-csr')).toBeInTheDocument();
  });

  it('locks the Branch filter to the assigned branch for Branch Director accounts', () => {
    monthlyTestState.role = 'Branch Director';
    monthlyTestState.currentUser = {
      email: 'director@sgh.test',
      accessible_regions: ['UAE'],
      accessible_functions: ['RCM', 'CSR'],
      accessible_branches: ['dubai'],
      assigned_region: 'UAE',
    };
    monthlyTestState.catalog = {
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        periods: [{ year: 2026, month: 'October', key: '2026-10' }],
        months: ['October'],
        scopes: [],
        teams: [
          { team: 'Coding', region: 'UAE', functions: ['RCM'], performance_levels: ['Employee'] },
          { team: 'CSR', region: 'UAE', functions: ['CSR'], performance_levels: ['Employee'] },
        ],
        authorized_functions: ['RCM', 'CSR'],
      },
    };
    monthlyTestState.summary = {
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      data: [
        {
          identity: { employee_id: 'U-DXB-1', name: 'Dubai Coder', team: 'Coding', month: 'October' },
          region: 'UAE',
          branch_key: 'dubai',
          year: 2026,
          performance_level: 'Employee',
          raw_data: { Branch: 'Dubai' },
          evaluation: { score: 0.92, grade: 'B' },
          kpi_values: [],
        },
        {
          identity: { employee_id: 'U-AJM-1', name: 'Ajman CSR', team: 'CSR', month: 'October' },
          region: 'UAE',
          branch_key: 'ajman',
          year: 2026,
          performance_level: 'Employee',
          raw_data: { Branch: 'Ajman' },
          evaluation: { score: 0.64, grade: 'E' },
          kpi_values: [],
        },
      ],
    };

    render(
      <MemoryRouter initialEntries={['/monthly-presentation?region=uae&period=2026-10']}>
        <MonthlyPresentationView />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('header-branch-badge')).toHaveTextContent('Dubai');
    expect(screen.getByTestId('active-branch-pill')).toHaveTextContent('Branch: Dubai');
    expect(screen.queryByRole('button', { name: /Clear Dubai branch filter/ })).not.toBeInTheDocument();
    expect(screen.getByTestId('function-card-rcm')).toBeInTheDocument();
    expect(screen.queryByTestId('function-card-csr')).not.toBeInTheDocument();

    fireEvent.click(within(screen.getByTestId('presentation-control-bar')).getByRole('button', { name: /Executive filters/ }));
    const dialog = screen.getByRole('dialog', { name: 'Executive filters' });
    const branchSelect = within(dialog).getByLabelText('Branch') as HTMLSelectElement;
    expect(branchSelect).toBeDisabled();
    expect(branchSelect.value).toBe('dubai');
  });

  it('populates Key Movers (What Moved the Score) from live summary records and updates across regions', () => {
    monthlyTestState.catalog!.data.periods = [
      { year: 2026, month: 'September', key: '2026-09' },
      { year: 2026, month: 'August', key: '2026-08' },
    ];
    monthlyTestState.catalog!.data.months = ['September', 'August'];
    monthlyTestState.summary = {
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      data: [
        {
          identity: { employee_id: 'E-INB-1', name: 'Sara', team: 'Inbound', month: 'August' },
          region: 'EGY',
          year: 2026,
          performance_level: 'Employee',
          raw_data: {},
          evaluation: { score: 0.72, grade: 'D' },
          kpi_values: [
            { kpi_key: 'Attendance', label: 'Attendance Rate', actual_value: 0.60, target_value: 0.75, unit: '%', direction: 'higher_better', weight_applied: 0.7, achievement_ratio: 0.80, contribution: 0.56 },
            { kpi_key: 'Booking', label: 'Booking Rate', actual_value: 0.52, target_value: 0.65, unit: '%', direction: 'higher_better', weight_applied: 0.3, achievement_ratio: 0.80, contribution: 0.24 },
          ],
        },
        {
          identity: { employee_id: 'E-INB-1', name: 'Sara', team: 'Inbound', month: 'September' },
          region: 'EGY',
          year: 2026,
          performance_level: 'Employee',
          raw_data: {},
          evaluation: { score: 0.80, grade: 'C' },
          kpi_values: [
            { kpi_key: 'Attendance', label: 'Attendance Rate', actual_value: 0.69, target_value: 0.75, unit: '%', direction: 'higher_better', weight_applied: 0.7, achievement_ratio: 0.92, contribution: 0.644 },
            { kpi_key: 'Booking', label: 'Booking Rate', actual_value: 0.455, target_value: 0.65, unit: '%', direction: 'higher_better', weight_applied: 0.3, achievement_ratio: 0.70, contribution: 0.21 },
          ],
        },
        {
          identity: { employee_id: 'U-CSR-1', name: 'Noor', team: 'CSR', month: 'August' },
          region: 'UAE',
          branch_key: 'dubai',
          year: 2026,
          performance_level: 'Employee',
          raw_data: { Branch: 'Dubai' },
          evaluation: { score: 0.82, grade: 'C' },
          kpi_values: [
            { kpi_key: 'CSRRejection', label: 'CSR Rejection %', actual_value: 0.012, target_value: 0.005, unit: '%', direction: 'lower_better', weight_applied: 1.0, achievement_ratio: 0.42, contribution: 0.42 },
          ],
        },
        {
          identity: { employee_id: 'U-CSR-1', name: 'Noor', team: 'CSR', month: 'September' },
          region: 'UAE',
          branch_key: 'dubai',
          year: 2026,
          performance_level: 'Employee',
          raw_data: { Branch: 'Dubai' },
          evaluation: { score: 0.90, grade: 'B' },
          kpi_values: [
            { kpi_key: 'CSRRejection', label: 'CSR Rejection %', actual_value: 0.006, target_value: 0.005, unit: '%', direction: 'lower_better', weight_applied: 1.0, achievement_ratio: 0.83, contribution: 0.83 },
          ],
        },
      ],
    };

    render(
      <MemoryRouter initialEntries={['/monthly-presentation?region=egy&period=2026-09']}>
        <MonthlyPresentationView />
      </MemoryRouter>,
    );

    const driversSection = document.getElementById('presentation-section-drivers')!;
    expect(driversSection).not.toBeNull();
    expect(within(driversSection).getByRole('heading', { name: 'What Moved the Score vs August' })).toBeInTheDocument();
    expect(within(driversSection).queryByText('No negative drivers in this region.')).not.toBeInTheDocument();
    expect(within(driversSection).queryByText('No positive drivers in this region.')).not.toBeInTheDocument();
    expect(within(driversSection).getAllByText('Attendance Rate').length).toBeGreaterThan(0);
    expect(within(driversSection).getByText('Booking Rate')).toBeInTheDocument();

    // Switching to UAE updates Key Movers dynamically to UAE CSR drivers.
    fireEvent.click(screen.getByTestId('region-uae'));
    expect(within(driversSection).getAllByText('CSR Rejection %').length).toBeGreaterThan(0);
    expect(within(driversSection).queryByText('Booking Rate')).not.toBeInTheDocument();
  });

  it('recalculates Call Center Outbound Attendance Rate and score when switching branches in Monthly Report', () => {
    monthlyTestState.catalog!.data.teams = [
      { team: 'Outbound', region: 'EGY', functions: ['Call Center'], performance_levels: ['Employee'] },
      { team: 'CSR', region: 'UAE', functions: ['CSR'], performance_levels: ['Employee'] },
    ];
    monthlyTestState.catalog!.data.periods = [{ year: 2026, month: 'October', key: '2026-10' }];
    monthlyTestState.catalog!.data.months = ['October'];
    monthlyTestState.summary = {
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      data: [
        {
          identity: { employee_id: 'OB-1', name: 'Abdelrahman', team: 'Outbound', month: 'October' },
          region: 'EGY',
          year: 2026,
          performance_level: 'Employee',
          calls: { total_handled: 100, inbound: 0, outbound: 100, abandoned: 0 },
          geo: {
            bookings: { dubai: 100, sharjah: 25, ajman: 0, clinics: 0 },
            attended: { dubai: 40, sharjah: 20, ajman: 0, clinics: 0 },
          },
          raw_data: { 'A.Attend%': 0.48, 'T.Attend%': 0.65, 'A.Booking%': 0.3, 'T.Booking%': 0.3 },
          evaluation: { score: 0.78, grade: 'D' },
          kpi_values: [
            { kpi_key: 'Attendance', label: 'Attendance Rate', actual_value: 0.48, target_value: 0.65, unit: '%', direction: 'higher_better', weight_applied: 0.7, achievement_ratio: 0.48 / 0.65, contribution: (0.48 / 0.65) * 0.7 },
            { kpi_key: 'Booking', label: 'Booking Rate', actual_value: 0.30, target_value: 0.30, unit: '%', direction: 'higher_better', weight_applied: 0.3, achievement_ratio: 1.0, contribution: 0.30 },
          ],
        },
      ],
    };

    render(
      <MemoryRouter initialEntries={['/monthly-presentation?region=all&period=2026-10&deepDive=call-center&team=outbound']}>
        <MonthlyPresentationView />
      </MemoryRouter>,
    );

    const allScore = screen.getByTestId('team-deep-dive-score').textContent;
    expect(screen.getAllByText('48.0%').length).toBeGreaterThan(0);

    // Open Monthly filters and choose Sharjah (20 / 25 = 80.0% Attendance -> higher score).
    fireEvent.click(within(screen.getByTestId('presentation-control-bar')).getByRole('button', { name: /Executive filters/i }));
    const dialog = screen.getByRole('dialog', { name: 'Executive filters' });
    fireEvent.change(within(dialog).getByLabelText('Branch'), { target: { value: 'sharjah' } });
    const sharjahScore = screen.getByTestId('team-deep-dive-score').textContent;
    expect(screen.getAllByText('80.0%').length).toBeGreaterThan(0);
    expect(sharjahScore).not.toBe(allScore);

    // Switch to Dubai (40 / 100 = 40.0% Attendance -> lower score than Sharjah and All).
    fireEvent.change(within(dialog).getByLabelText('Branch'), { target: { value: 'dubai' } });
    const dubaiScore = screen.getByTestId('team-deep-dive-score').textContent;
    expect(screen.getAllByText('40.0%').length).toBeGreaterThan(0);
    expect(dubaiScore).not.toBe(sharjahScore);
  });

  it('shows Corrective actions on the Monthly Review main page only instead of Teams without data', () => {
    monthlyTestState.role = 'Admin';
    monthlyTestState.catalog!.data.periods = [{ year: 2026, month: 'September', key: '2026-09' }];
    monthlyTestState.catalog!.data.months = ['September'];
    monthlyTestState.catalog!.data.teams = [
      { team: 'Pre-Approvals IP', region: 'EGY', functions: ['RCM'], performance_levels: ['Employee'] },
      { team: 'Coding EGY', region: 'EGY', functions: ['RCM'], performance_levels: ['Employee'] },
      { team: 'CSR', region: 'UAE', functions: ['CSR'], performance_levels: ['Employee'] },
    ];
    monthlyTestState.summary = {
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      data: [
        {
          identity: { employee_id: 'E-PA-1', name: 'Mona', team: 'Pre-Approvals IP', month: 'September' },
          region: 'EGY',
          year: 2026,
          performance_level: 'Employee',
          raw_data: {},
          evaluation: { score: 0.81, grade: 'C' },
          kpi_values: [],
        },
        {
          identity: { employee_id: 'U-CSR-1', name: 'Noor', team: 'CSR', month: 'September' },
          region: 'UAE',
          branch_key: 'dubai',
          year: 2026,
          performance_level: 'Employee',
          raw_data: { Branch: 'Dubai' },
          evaluation: { score: 0.88, grade: 'B' },
          kpi_values: [],
        },
      ],
    };
    monthlyTestState.actions = [
      {
        id: 'act-1',
        employee_id: 'E-PA-1',
        employee_name: 'Mona',
        team: 'Pre-Approvals IP',
        month: 'September',
        action_type: 'Coaching',
        action_text: 'Coach on initial error rate',
        root_cause_note: 'High Initial Error Rate',
        created_by: 'Admin',
        created_at: '2026-09-18T10:00:00Z',
        synced: true,
        status: 'Open',
      },
      {
        id: 'act-2',
        employee_id: 'U-CSR-1',
        employee_name: 'Noor',
        team: 'CSR',
        month: 'September',
        action_type: 'PIP',
        action_text: 'Reduce booking drop',
        root_cause_note: 'Low Booking Rate',
        created_by: 'Admin',
        created_at: '2026-09-20T10:00:00Z',
        synced: true,
        status: 'Open',
      },
    ];
    const apiSpy = vi.spyOn(apiClientModule, 'apiFetch').mockResolvedValue({ success: true, data: { actions: [] } });

    render(
      <MemoryRouter initialEntries={['/monthly-presentation?period=2026-09']}>
        <MonthlyPresentationView />
      </MemoryRouter>,
    );

    // Coding EGY has no September records, yet the main page hides Teams without data and renders Corrective actions.
    expect(screen.queryByTestId('monthly-teams-without-data')).not.toBeInTheDocument();
    const card = screen.getByTestId('corrective-action-insights');
    expect(within(card).getByRole('heading', { name: 'Corrective actions' })).toBeInTheDocument();
    expect(within(card).getByText('Company-wide · September 2026 · Decision patterns')).toBeInTheDocument();
    expect(within(card).getByText('Actions this month').parentElement).toHaveTextContent('2');
    expect(within(card).getByText('Employees actioned').parentElement).toHaveTextContent('2');
    expect(within(card).getByText('Teams with actions').parentElement).toHaveTextContent('2');
    expect(within(card).getByRole('link', { name: 'Open Corrective Actions' })).toHaveAttribute('href', '/corrective-actions?month=September');

    // Narrowing to Offshore Egypt scopes the card to EGY actions only.
    fireEvent.click(screen.getByTestId('region-egy'));
    expect(within(card).getByText('Offshore Egypt · September 2026 · Decision patterns')).toBeInTheDocument();
    expect(within(card).getByText('Actions this month').parentElement).toHaveTextContent('1');
    const teamRanks = within(card).getAllByTestId('action-team-rank');
    expect(teamRanks).toHaveLength(1);
    expect(teamRanks[0]).toHaveTextContent('Pre-Approvals IP');
    expect(teamRanks[0]).not.toHaveTextContent('CSR');

    // Navigating into Function Deep Dive does NOT render the overview Corrective actions card.
    fireEvent.click(screen.getByTestId('function-card-rcm'));
    expect(screen.queryByTestId('corrective-action-insights')).not.toBeInTheDocument();
    apiSpy.mockRestore();
  });

  it('hides Corrective actions on Monthly Review main page for Viewer role', () => {
    monthlyTestState.role = 'Viewer';
    monthlyTestState.catalog!.data.periods = [{ year: 2026, month: 'September', key: '2026-09' }];
    monthlyTestState.catalog!.data.months = ['September'];
    monthlyTestState.summary = {
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      data: [
        {
          identity: { employee_id: 'E-PA-1', name: 'Mona', team: 'Pre-Approvals IP', month: 'September' },
          region: 'EGY',
          year: 2026,
          performance_level: 'Employee',
          raw_data: {},
          evaluation: { score: 0.81, grade: 'C' },
          kpi_values: [],
        },
      ],
    };

    render(
      <MemoryRouter initialEntries={['/monthly-presentation?period=2026-09']}>
        <MonthlyPresentationView />
      </MemoryRouter>,
    );

    expect(screen.queryByTestId('monthly-teams-without-data')).not.toBeInTheDocument();
    expect(screen.queryByTestId('corrective-action-insights')).not.toBeInTheDocument();
  });

  it('renders a 6-month trend card for UAE role-based teams (CSR) and populated trend for Coding in All regions', () => {
    monthlyTestState.catalog!.data.periods = [
      { year: 2026, month: 'August', key: '2026-08' },
      { year: 2026, month: 'September', key: '2026-09' },
    ];
    monthlyTestState.catalog!.data.months = ['August', 'September'];
    monthlyTestState.catalog!.data.teams = [
      { team: 'Coding EGY', region: 'EGY', functions: ['RCM'], performance_levels: ['Employee'] },
      { team: 'Coding', region: 'UAE', functions: ['RCM'], performance_levels: ['Employee'] },
      { team: 'CSR', region: 'UAE', functions: ['CSR'], performance_levels: ['Employee'] },
    ];
    monthlyTestState.summary = {
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      data: [
        {
          identity: { employee_id: 'EGY-C1', name: 'Mona', team: 'Coding EGY', month: 'August' },
          region: 'EGY', year: 2026, performance_level: 'Employee', raw_data: {},
          evaluation: { score: 0.60, grade: 'E' }, kpi_values: [],
        },
        {
          identity: { employee_id: 'UAE-C1', name: 'Omar', team: 'Coding', month: 'August' },
          region: 'UAE', branch_key: 'dubai', year: 2026, performance_level: 'Employee', raw_data: { Branch: 'Dubai' },
          evaluation: { score: 0.80, grade: 'C' }, kpi_values: [],
        },
        {
          identity: { employee_id: 'EGY-C1', name: 'Mona', team: 'Coding EGY', month: 'September' },
          region: 'EGY', year: 2026, performance_level: 'Employee', raw_data: {},
          evaluation: { score: 0.50, grade: 'E' }, kpi_values: [],
        },
        {
          identity: { employee_id: 'UAE-C1', name: 'Omar', team: 'Coding', month: 'September' },
          region: 'UAE', branch_key: 'dubai', year: 2026, performance_level: 'Employee', raw_data: { Branch: 'Dubai' },
          evaluation: { score: 0.80, grade: 'C' }, kpi_values: [],
        },
        {
          identity: { employee_id: 'UAE-CSR-1', name: 'Noor', team: 'CSR', month: 'August', position: 'CSR' },
          region: 'UAE', branch_key: 'dubai', year: 2026, performance_level: 'Employee', raw_data: { Branch: 'Dubai' },
          evaluation: { score: 0.80, grade: 'C' }, kpi_values: [],
        },
        {
          identity: { employee_id: 'UAE-CSR-1', name: 'Noor', team: 'CSR', month: 'September', position: 'CSR' },
          region: 'UAE', branch_key: 'dubai', year: 2026, performance_level: 'Employee', raw_data: { Branch: 'Dubai' },
          evaluation: { score: 0.88, grade: 'B' }, kpi_values: [],
        },
      ],
    };

    const { unmount } = render(
      <MemoryRouter initialEntries={['/monthly-presentation?region=all&period=2026-09&deepDive=rcm&team=coding']}>
        <MonthlyPresentationView />
      </MemoryRouter>,
    );

    const codingTrend = screen.getByTestId('team-score-trend');
    expect(within(codingTrend).getByTestId('team-score-trend-mom')).toHaveTextContent('-5.0 pts MoM vs Aug');
    expect(screen.getByTestId('team-deep-dive-score')).toHaveTextContent('65.0%');
    unmount();

    render(
      <MemoryRouter initialEntries={['/monthly-presentation?region=uae&period=2026-09&deepDive=csr&role=csr-dubai']}>
        <MonthlyPresentationView />
      </MemoryRouter>,
    );

    const uaeRoleTrend = screen.getByTestId('role-score-trend');
    expect(within(uaeRoleTrend).getByTestId('role-score-trend-mom')).toHaveTextContent('+8.0 pts MoM vs Aug');
  });
});
