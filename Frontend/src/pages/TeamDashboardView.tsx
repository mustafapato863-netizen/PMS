import './PageEnhancements.css';
import { lazy, Suspense, useState, useMemo, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useTeamData, usePerformanceData, parseAHTtoSeconds, formatSecondsToMMSS, agentMatchesLocation, refreshPerformanceData, resolveTeamMonths, hasRealActivity } from '../hooks/usePerformanceData';
import { useActionStore } from '../hooks/useActionStore';
import { useMonthParam } from '../hooks/useMonthParam';
import { useLocationParam, useLocationsParam } from '../hooks/useLocationParam';
import EmployeeActionModal from '../components/team/EmployeeActionModal';
import { OperationalViewSkeleton } from '../components/common/SkeletonLoader';
import { TrendingUp, Target, Activity, Phone, Shield, Lightbulb, Edit2, Check, X, Award, AlertCircle, AlertTriangle, MessageSquare, Code, Headphones, Pill, Users, Send } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { TeamAgentRow, TeamWeightConfig } from '../hooks/usePerformanceData';
import { TEAM_NAME_MAP, TEAM_DB_NAME_MAP, resolveTeamRouteId, usesStoredPeriodScore, MERGED_OP_FINAL_TEAM, MERGED_IP_FINAL_TEAM, PRE_APPROVALS_UAE_TEAM, PRE_APPROVALS_UAE_SOURCE_TEAMS, CALL_CENTER_TEAM, RCM_TEAM, RCM_DOMAIN_LABELS, callCenterChannelForTeam, isCallCenterChannelTeam, isPreApprovalsWorkflowTeam, isRcmDomainTeam, isRcmGroupTeam, egyptRcmTeamLabel, egyptRcmTeamValue, sameEgyptRcmTeam, isMergedBranchTeam, isMergedOpFinalTeam, sameCanonicalTeam, inboundCallCount, isHossamRecord } from '../types';
import { isPreApprovalsSubTeam } from '../features/executive/functions';
import { countryForSharedRoute, dedupeEgyptResubmissionRecords, isEgyptResubmissionTeam, legacySharedTeamRedirect, parseTeamCountry, sourceNamesFor } from '../features/team/countryTeamIdentity';
import type { AgentRecord, GeoBreakdown, LocationKey, PreApprovalsWorkflowFilter, CallCenterChannelFilter, RcmDomainFilter, RcmGroupFilter } from '../types';
import { useUserRole } from '../context/RoleContext';
import { useAuth } from '../context/auth';
import { API_BASE } from '../config';
import { apiFetch } from '../lib/apiClient';

// Import sub-components
import NoDataEmptyState from '../components/common/NoDataEmptyState';
import Breadcrumb from '../components/common/Breadcrumb';
import KpiCard from '../components/common/KpiCard';
import TeamHeader from '../components/team/TeamHeader';
import TeamFilterDock from '../components/team/TeamFilterDock';
import TeamKpiSection from '../components/team/TeamKpiSection';
import PreApprovalsWorkflowSummary from '../components/team/PreApprovalsWorkflowSummary';
import CallCenterChannelSummary from '../components/team/CallCenterChannelSummary';
import RcmDomainSummary from '../components/team/RcmDomainSummary';
import RcmGroupSummary from '../components/team/RcmGroupSummary';
import RcmEgyptTeamSummary from '../components/team/RcmEgyptTeamSummary';
import TeamRosterSection from '../components/team/TeamRosterSection';
import TeamPerformanceAnalysis from '../components/team/TeamPerformanceAnalysis';
import { TeamPerformanceIntelligence } from '../components/team/TeamPerformanceIntelligence';
import { useInsightsWorkspace } from '../hooks/api/useInsightsWorkspace';
import { usePerformanceLevelParam } from '../hooks/usePerformanceLevelParam';
import { usePreApprovalsWorkflowParam } from '../hooks/usePreApprovalsWorkflowParam';
import { useCallCenterChannelParam } from '../hooks/useCallCenterChannelParam';
import { useRcmDomainParam } from '../hooks/useRcmDomainParam';
import { useRcmGroupParam } from '../hooks/useRcmGroupParam';
import { useRcmEgyptTeamParam } from '../hooks/useRcmEgyptTeamParam';
import { resolveDisplayScore } from '../utils/kpiScore';
import { matchesTeamConfig, normalizeTeamName } from '../hooks/api/useKpiWeights';
import { isCorporateBalancedScorecard } from '../features/team/balancedScorecardNavigation';
import { useTeamConfig } from '../hooks/useTeamConfig';
import { GRADE_PALETTE, GRADE_THRESHOLDS } from '../constants/grades';
import { buildTeamKpiAnalysis } from '../features/team/teamKpiAnalysis';
import { aggregatePreApprovalsIpMetrics } from '../features/team/preApprovalsIpMetrics';
import { buildTeamKpiSixMonthTrends } from '../features/team/kpiSixMonthTrend';
import { aggregateConfiguredTeamKpis, averagePrintedChannelScores, calculateAggregatedTeamPerformance, channelBoardScore, displayedTeamScore, headlineTeamScore, recordsUseAppliedPin, scoreMonthKey, trendPointScore } from '../features/team/teamKpiAggregator';
import type { TeamConfig } from '../schemas/teamConfig.schema';
import { formatMonthChange, missingMonthChangeText } from '../features/team/monthChange';
import { filterByReportingPeriod, overviewPeriodSelector, parseReportingSelector, reportingMonthName, shortMonthLabel } from '../hooks/api/scopedPeriod';
import { resolveAvailableTeamPeriods } from '../features/team/teamPeriods';
import { canAccessBroadAppPages, canAccessFunctionSummary, hasAllTeamsScope, isScopedDirectorRole } from '../lib/access';
import { directorScope } from '../lib/directorScope';
import { teamExportFailureAlert } from '../features/team/teamExportFailure';
import { useFunctionScope } from '../features/executive/useFunctionScope';
import { teamBreadcrumbs } from '../features/executive/functions';
import { ContextualAssistantPanel } from '../components/ai/ContextualAssistantPanel';
import type { PageContextV1 } from '../features/ai/types';

const TeamChartsSection = lazy(() => import('../components/team/TeamChartsSection'));
const BalancedScorecardWorkspace = lazy(() => import('../components/team/BalancedScorecardWorkspace'));

const NO_SHARED_TEAM_SOURCES: readonly string[] = [];
const PAGE_SIZE = 15;

const MONTH_NUMBER: Record<string, number> = {
  January: 1, February: 2, March: 3, April: 4, May: 5, June: 6,
  July: 7, August: 8, September: 9, October: 10, November: 11, December: 12,
};

const GRADE_PIE_COLORS = {
  A: GRADE_PALETTE.A.gauge,
  B: GRADE_PALETTE.B.gauge,
  C: GRADE_PALETTE.C.gauge,
  D: GRADE_PALETTE.D.gauge,
  E: GRADE_PALETTE.E.gauge,
};

const getActionTypeIcon = (type: string) => {
  switch (type) {
    case 'Training': return Target;
    case 'Reward': return Award;
    case 'PIP': return AlertTriangle;
    case 'Monitor': return Activity;
    default: return MessageSquare;
  }
};

const getActionTypeColor = (type: string) => {
  switch (type) {
    case 'Training': return 'from-blue-500 to-indigo-500 text-white';
    case 'Reward': return 'from-emerald-500 to-teal-500 text-white';
    case 'PIP': return 'from-rose-500 to-pink-500 text-white';
    case 'Monitor': return 'from-amber-500 to-orange-500 text-white';
    default: return 'from-purple-500 to-fuchsia-500 text-white';
  }
};

const getGeoValue = (geo: GeoBreakdown | undefined, loc: LocationKey) => {
  if (!geo) return 0;
  if (loc === 'all') {
    return (geo.dubai || 0) + (geo.sharjah || 0) + (geo.ajman || 0) + (geo.clinics || 0);
  }
  return geo[loc] || 0;
};

const sameTeam = (left: string | null | undefined, right: string | null | undefined) =>
  (isEgyptResubmissionTeam(left) && isEgyptResubmissionTeam(right)) || sameCanonicalTeam(left, right);

const departmentIdentity = (value: string | null | undefined) =>
  String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Parent department rows stay on the comprehensive view. Channel and domain rows do not match. */
const isExactDepartmentTeam = (value: string | null | undefined, department: string) =>
  departmentIdentity(value) === departmentIdentity(department);

const EMPTY_POSITION_METRICS = {
  attendCR: 0,
  bookingCR: 0,
  avgAHT: '0:00',
  avgAHTSec: 0,
  abandonRate: 0,
  reachabilityRate: 0,
  totalBookings: 0,
  totalAttended: 0,
  totalCallsHandled: 0,
  totalAbandoned: 0,
  utzRate: 0,
  hasUtz: false,
};

function positionDepartmentView(
  positionRows: TeamAgentRow[],
  config: TeamConfig | undefined,
  location: LocationKey,
) {
  const aggregate = calculateAggregatedTeamPerformance(
    positionRows.map((row) => row.raw),
    config,
    { location },
  );
  const classCounts = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  positionRows.forEach((row) => {
    if (row.gradeClass in classCounts) classCounts[row.gradeClass] += 1;
  });
  const total = positionRows.length;
  const employeeAverage = total > 0
    ? positionRows.reduce((sum, row) => sum + scoreForDisplay(row), 0) / total
    : 0;
  return {
    totalAgents: total,
    avgScore: employeeAverage || (aggregate?.score ?? 0),
    pctAB: total > 0 ? ((classCounts.A + classCounts.B) / total) * 100 : 0,
    pctDE: total > 0 ? ((classCounts.D + classCounts.E) / total) * 100 : 0,
    classCounts,
    teamMetrics: {
      ...EMPTY_POSITION_METRICS,
      dynamicKpis: aggregate ? [...aggregate.kpis.values()] : [],
    },
  };
}

function DepartmentPositionKpis({
  view,
  teamId,
  teamName,
  month,
}: {
  view: ReturnType<typeof positionDepartmentView>;
  teamId: string;
  teamName: string;
  month: string;
}) {
  if (view.totalAgents === 0 || view.avgScore === 0) return null;
  return (
    <section id={`${teamId}-support-positions`} aria-label={`${teamName} positions`} className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <div>
          <h3 className="heading-3">{teamName} — Support Positions</h3>
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Average performance and KPIs across support positions ({view.totalAgents} employees).
          </p>
        </div>
      </div>
      <TeamKpiSection
        totalAgents={view.totalAgents}
        avgScore={view.avgScore}
        pctAB={view.pctAB}
        pctDE={view.pctDE}
        classCounts={view.classCounts}
        isCallCenterView={false}
        isInbound={false}
        teamMetrics={view.teamMetrics}
        prevTeamMetrics={null}
        avgAHTSec={0}
        teamId={teamId}
        headcountNote="Position headcount"
        month={month}
        teamName={teamName}
      />
    </section>
  );
}

const scoreForDisplay = (row: TeamAgentRow) => row.displayWeightedScore ?? row.score;

const configuredKpiActual = (
  kpis: ReturnType<typeof aggregateConfiguredTeamKpis>,
  label: string,
) => kpis.get(label.trim().toLowerCase().replace(/[^a-z0-9]+/g, ''))?.actual;

const configuredKpiPercent = (
  kpis: ReturnType<typeof aggregateConfiguredTeamKpis>,
  label: string,
) => {
  const actual = configuredKpiActual(kpis, label);
  return actual === undefined ? undefined : actual * 100;
};

/** Egypt Inbound Booking CR is total bookings / inbound calls, including the team total. */
const inboundBookingPercent = (bookings: number, inboundCalls: number) =>
  inboundCalls > 0 ? (bookings / inboundCalls) * 100 : 0;

interface TeamDashboardViewProps {
  teamIdOverride?: string;
}

const TeamDashboardView = ({ teamIdOverride }: TeamDashboardViewProps = {}) => {
  const { teamId: routeTeamId } = useParams<{ teamId: string }>();
  // Legacy ids and name slugs resolve to the canonical route id for the page itself.
  // Team actions keep the id the link used (requestedTeamId): the backend matches
  // that string to a team row, so notes saved before this change stay where they are.
  const requestedTeamId = teamIdOverride ?? routeTeamId;
  const legacyRedirect = teamIdOverride ? null : legacySharedTeamRedirect(routeTeamId);
  const teamId = teamIdOverride ?? (routeTeamId === 'all' ? routeTeamId : legacyRedirect?.routeId ?? resolveTeamRouteId(routeTeamId) ?? routeTeamId);
  const canonicalTeamId = legacyRedirect?.routeId ?? (teamId === 'all' ? null : resolveTeamRouteId(teamId));
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { role, fetchWithRole } = useUserRole();
  const functionScope = useFunctionScope();
  const { currentUser } = useAuth();

  // Resolve team identity before loading config-driven defaults. New teams should
  // not require another hardcoded region branch in this page.
  const resolvedTeamName = canonicalTeamId ? TEAM_DB_NAME_MAP[canonicalTeamId] : null;
  const isPreApprovalsParent = resolvedTeamName === PRE_APPROVALS_UAE_TEAM;
  const isCallCenterParent = resolvedTeamName === CALL_CENTER_TEAM;
  const isRcmParent = resolvedTeamName === RCM_TEAM;
  const isMergedTeam = isMergedBranchTeam(resolvedTeamName) || isPreApprovalsParent || isCallCenterParent;
  const isMergedOpFinal = isMergedOpFinalTeam(resolvedTeamName);
  const mergedTeamName = isMergedOpFinal ? MERGED_OP_FINAL_TEAM : MERGED_IP_FINAL_TEAM;
  const teamName = isPreApprovalsParent
    ? PRE_APPROVALS_UAE_TEAM
    : isCallCenterParent
      ? CALL_CENTER_TEAM
      : isRcmParent
        ? RCM_TEAM
      : isMergedTeam ? mergedTeamName : resolvedTeamName;
  const displayName = teamId === 'all'
    ? 'All Teams'
    : isPreApprovalsParent
      ? PRE_APPROVALS_UAE_TEAM
      : isCallCenterParent
        ? CALL_CENTER_TEAM
        : isRcmParent
          ? RCM_TEAM
      : isMergedTeam
      ? mergedTeamName
      : (canonicalTeamId ? TEAM_NAME_MAP[canonicalTeamId] : '');
  const [regionSelection, setRegionSelection] = useState<{
    teamName: string | null;
    value: 'All' | 'EGY' | 'UAE';
  } | null>(null);
  const { location: requestedLocation, setLocation: setRequestedLocation } = useLocationParam('all');
  const assigned = directorScope(role, currentUser);
  const sharedCountry = countryForSharedRoute(
    canonicalTeamId,
    legacyRedirect?.region ?? searchParams.get('region'),
    assigned.regionLocked ? assigned.region : null,
  );
  const sourceTeams = sharedCountry ? sourceNamesFor(canonicalTeamId, sharedCountry) : NO_SHARED_TEAM_SOURCES;
  const scopedTeamName = sourceTeams[0] || teamName;
  const canSwitchCountry = Boolean(sharedCountry && !assigned.branchLocked && !assigned.regionLocked && (
    !currentUser || hasAllTeamsScope(role, currentUser) || functionScope.restricted
    || (['EGY', 'UAE'] as const).every((country) => sourceNamesFor(canonicalTeamId, country).some((source) =>
      currentUser.accessible_teams?.some((team) => normalizeTeamName(team) === normalizeTeamName(source)),
    ))
  ));
  const lockedRegionLabel = assigned.regionLocked ? assigned.regionLabel
    : sharedCountry && !canSwitchCountry ? (sharedCountry === 'EGY' ? 'Egypt (EGY)' : 'UAE') : undefined;
  useEffect(() => {
    if (legacyRedirect) {
      const next = new URLSearchParams(searchParams);
      if (sharedCountry) next.set('region', sharedCountry);
      navigate(`/team/${legacyRedirect.routeId}?${next.toString()}`, { replace: true });
      return;
    }
    if (!sharedCountry || parseTeamCountry(searchParams.get('region')) === sharedCountry) return;
    const next = new URLSearchParams(searchParams);
    next.set('region', sharedCountry);
    setSearchParams(next, { replace: true });
  }, [legacyRedirect, navigate, searchParams, setSearchParams, sharedCountry]);
  const { locations: requestedBranches, setLocations: setBranchSelections } = useLocationsParam(['all']);
  const branchSelections: LocationKey[] = assigned.branchLocked
    ? assigned.branches.filter((value): value is LocationKey => ['dubai', 'sharjah', 'ajman', 'clinics'].includes(value))
    : requestedBranches;
  const location: LocationKey = assigned.branchLocked ? (assigned.branch as LocationKey | undefined) ?? 'all' : isMergedTeam ? 'all' : requestedLocation;
  const setLocation = setRequestedLocation;
  const { month, setMonth } = useMonthParam('All');
  const selectedPeriod = overviewPeriodSelector(searchParams.get('period'), month);
  const selectedYear = searchParams.get('year');
  const monthNumber = MONTH_NUMBER[month];
  const monthSelector = selectedPeriod === month && monthNumber && /^\d{4}$/.test(selectedYear ?? '')
    ? `${selectedYear}-${String(monthNumber).padStart(2, '0')}`
    : selectedPeriod;
  const { performanceLevel, setPerformanceLevel } = usePerformanceLevelParam('All');
  const { workflow: preApprovalsWorkflow, setWorkflow: setPreApprovalsWorkflow } = usePreApprovalsWorkflowParam('all');
  const { channel: callCenterChannel, setChannel: setCallCenterChannel } = useCallCenterChannelParam('all');
  const { domain: rcmDomain, setDomain: setRcmDomain } = useRcmDomainParam('all');
  const { group: rcmGroup, setGroup: setRcmGroup } = useRcmGroupParam('all');
  const { egyTeam, setEgyTeam } = useRcmEgyptTeamParam();

  // Executive Summary > Function > Team or parent view > Sub-team (see teamBreadcrumbs).
  const allTeamsHref = isScopedDirectorRole(role) || assigned.branchLocked || assigned.regionLocked ? '/executive' : '/team/all';
  const breadcrumbs = useMemo(() => {
    const base = teamBreadcrumbs({
      team: teamName,
      displayName,
      canOpenFunctionSummary: canAccessFunctionSummary(role),
      allTeamsHref,
    });
    if (isRcmParent) {
      if (rcmGroup === 'offshore_egy') {
        const result = [...base];
        if (egyTeam) {
          result.push({ label: 'Offshore EGY', href: '/team/rcm?group=offshore_egy' });
          result.push({ label: egyptRcmTeamLabel(egyTeam), icon: 'team' });
        } else {
          result.push({ label: 'Offshore EGY', icon: 'team' });
        }
        return result;
      } else if (rcmGroup === 'uae') {
        const result = [...base];
        if (rcmDomain !== 'all') {
          result.push({ label: 'UAE', href: '/team/rcm?group=uae' });
          result.push({ label: RCM_DOMAIN_LABELS[rcmDomain], icon: 'team' });
        } else {
          result.push({ label: 'UAE', icon: 'team' });
        }
        return result;
      }
    }
    return base;
  }, [teamName, displayName, role, allTeamsHref, isRcmParent, rcmGroup, egyTeam, rcmDomain]);

  const canExport = role === 'Manager' || role === 'Admin' || role === 'General Manager';
  const [hoverTooltip, setHoverTooltip] = useState<{ text: string; x: number; y: number } | null>(null);
  const [weightsList, setWeightsList] = useState<TeamWeightConfig[]>([]);

  const workflowConfigTeam = isPreApprovalsParent
    ? preApprovalsWorkflow === 'op_final'
      ? MERGED_OP_FINAL_TEAM
      : preApprovalsWorkflow === 'ip_final'
        ? MERGED_IP_FINAL_TEAM
        : preApprovalsWorkflow === 'ip_elective'
          ? 'Pre-Approvals IP Elective Dubai'
          : ''
    : isCallCenterParent
      ? callCenterChannel === 'inbound'
        ? 'Inbound'
        : callCenterChannel === 'outbound'
          ? 'Outbound'
          : ''
    : isRcmParent
      ? rcmGroup === 'offshore_egy' && egyTeam
        ? egyTeam
        : rcmDomain === 'pre_approvals'
        ? rcmGroup === 'offshore_egy'
          ? 'Pre-Approvals IP'
          : preApprovalsWorkflow === 'op_final'
          ? MERGED_OP_FINAL_TEAM
          : preApprovalsWorkflow === 'ip_final'
            ? MERGED_IP_FINAL_TEAM
            : preApprovalsWorkflow === 'ip_elective'
              ? 'Pre-Approvals IP Elective Dubai'
              : PRE_APPROVALS_UAE_TEAM
        : rcmDomain === 'submission'
          ? rcmGroup === 'offshore_egy' ? 'Submission EGY' : 'Submission'
          : rcmDomain === 're_submission'
            ? rcmGroup === 'offshore_egy' ? 'Resubmission' : 'Re-Submission'
            : rcmDomain === 'coding'
              ? rcmGroup === 'offshore_egy' ? 'Coding EGY' : 'Coding'
              : ''
    : scopedTeamName || teamName || '';
  const { data: teamConfig } = useTeamConfig(workflowConfigTeam);
  const { data: inboundTeamConfig } = useTeamConfig(isCallCenterParent ? 'Inbound' : '');
  const { data: outboundTeamConfig } = useTeamConfig(isCallCenterParent ? 'Outbound' : '');
  const region = sharedCountry ?? (assigned.regionLocked
    ? parseTeamCountry(assigned.region) ?? 'All'
    : teamId === 'all' ? parseTeamCountry(searchParams.get('region')) ?? 'All'
    : regionSelection?.teamName === teamName
    ? regionSelection.value
    : isPreApprovalsParent ? 'UAE' : isCallCenterParent ? 'EGY' : teamName ? (teamConfig?.region ?? 'All') : 'All');
  const setRegion = (value: 'All' | 'EGY' | 'UAE') => {
    if (sharedCountry) {
      if (!canSwitchCountry || value === 'All' || value === sharedCountry) return;
      const next = new URLSearchParams(searchParams);
      next.set('region', value);
      for (const key of ['branch', 'branches', 'location', 'position', 'position_view', 'selected_kpi', 'employee_ids']) {
        next.delete(key);
      }
      setSearchParams(next);
      return;
    }
    setRegionSelection({ teamName, value });
  };
  const bscConfig = teamConfig?.performance_levels?.[performanceLevel === 'All' ? 'Managerial' : performanceLevel];
  const isBscContext = isCorporateBalancedScorecard(teamName, performanceLevel);
  // Management templates are DB-backed and may not exist in the static team
  // config (Marketing is the first such team). An explicitly configured,
  // disabled BSC remains disabled; a missing level config falls through to
  // the database-backed Balanced Scorecard API.
  const hasBalancedScorecard = isBscContext && !isMergedTeam && (
    bscConfig === undefined || !!bscConfig.balanced_scorecard?.enabled
  );
  const showBscFallbackMessage = isBscContext && !hasBalancedScorecard;

  const isTeamAccessRestricted = (() => {
    if (isScopedDirectorRole(role) && teamId === 'all') return true;
    // Function Viewer: scoped by accessible_functions, not accessible_teams; no all-teams view.
    if (functionScope.restricted) return teamId === 'all' || !functionScope.allowsTeam(scopedTeamName || teamName);
    if (!currentUser) return false;
    // Branch Directors are scoped by branch assignments rather than a static
    // team list. The backend enforces that branch scope on every data request.
    if (currentUser.role === 'Branch Director') {
      return !(currentUser.accessible_branches?.length);
    }
    if (currentUser.role === 'Regional Manager') return !(currentUser.accessible_regions?.length);
    if (hasAllTeamsScope(role, currentUser)) return false;
    if (!teamName) return false; // 'all' view has its own scoping
    if (sourceTeams.length) {
      const allowed = (currentUser.accessible_teams || []).map(normalizeTeamName);
      return !sourceTeams.some((source) => allowed.includes(normalizeTeamName(source)));
    }
    const normTeam = normalizeTeamName(teamName);
    const allowed = (currentUser.accessible_teams || []).map(normalizeTeamName);
    if (isRcmParent) {
      const rcmSourceTeams = [
        'RCM',
        'Coding',
        'Submission',
        'Re-Submission',
        'Pre-Approvals',
        'Pre-Approvals IP',
        'Pre-Approvals IP Offshore',
        ...PRE_APPROVALS_UAE_SOURCE_TEAMS,
        'Pre-Approvals IP Elective',
      ];
      return !rcmSourceTeams.some((source) => allowed.includes(normalizeTeamName(source)));
    }
    if (isMergedTeam) {
      const sourceTeams = isPreApprovalsParent
        ? PRE_APPROVALS_UAE_SOURCE_TEAMS
        : isCallCenterParent
          ? ['Inbound', 'Outbound']
        : isMergedOpFinal
          ? ['Pre-Approvals OP Dubai', 'Pre-Approvals OP Final SHJAJM']
          : ['Pre-Approvals IP Final Dubai', 'Pre-Approvals IP Final SHJAJM'];
      const hasSourceAccess = sourceTeams.some((source) => allowed.includes(normalizeTeamName(source)));
      const hasParentAccess = isPreApprovalsParent && allowed.includes(normalizeTeamName(PRE_APPROVALS_UAE_TEAM));
      const hasCallCenterParentAccess = isCallCenterParent && allowed.includes(normalizeTeamName(CALL_CENTER_TEAM));
      return !(hasParentAccess || hasCallCenterParentAccess || hasSourceAccess || allowed.includes(normalizeTeamName(mergedTeamName)));
    }
    return !allowed.includes(normTeam);
  })();

  const isCallCenterView = teamId?.toLowerCase() === 'inbound' || teamId?.toLowerCase() === 'outbound'
    || (isCallCenterParent && callCenterChannel !== 'all');
  const isCallCenterAggregate = isCallCenterParent && callCenterChannel === 'all';
  // Position configs stay off the operational channel and domain queries.
  const { data: callCenterPositionConfig } = useTeamConfig(isCallCenterAggregate ? CALL_CENTER_TEAM : '');
  const { data: rcmPositionConfig } = useTeamConfig(isRcmParent && rcmDomain === 'all' ? RCM_TEAM : '');
  const isInbound = teamId?.toLowerCase() === 'inbound'
    || (isCallCenterParent && callCenterChannel === 'inbound');
  const isEgyptInbound = teamId?.toLowerCase() === 'inbound'
    || (isCallCenterParent && callCenterChannel === 'inbound');
  const scoredTeamId = isCallCenterParent
    ? callCenterChannel === 'outbound' ? 'outbound' : 'inbound'
    : teamId;

  // Load current month's team data directly
  const {
    rows,
    avgScore: hookAvgScore,
    classCounts: hookClassCounts,
    pctAB: hookPctAB,
    pctDE: hookPctDE,
    totalAgents: hookTotalAgents,
    uniqueTeamCount: hookUniqueTeamCount,
    prevPeriodKey,
    previousPeriodAgents,
    loading,
    dataSource,
    errorMessage,
    prevAvgScore,
    prevPctAB,
    prevPctDE,
    prevTotalAgents,
  } = useTeamData(
    scopedTeamName || teamName,
    monthSelector,
    region,
    location,
    weightsList,
    performanceLevel,
    isMergedTeam && !isCallCenterParent ? branchSelections : undefined,
    isPreApprovalsParent ? preApprovalsWorkflow : 'all',
    isCallCenterParent ? callCenterChannel : 'all',
    isRcmParent ? rcmDomain : 'all',
    isRcmParent ? rcmGroup : 'all',
    isRcmParent && rcmGroup === 'offshore_egy' ? egyTeam : '',
    true,
    sourceTeams,
  );

  const { uniqueMonths, agents: allAgentsRaw } = usePerformanceData('All', location, region, 'All', true, sourceTeams.length > 1 ? undefined : scopedTeamName ?? undefined);
  const allAgents = useMemo(
    () => {
      const branchFiltered = isMergedTeam && !isCallCenterParent && !branchSelections.includes('all')
        ? allAgentsRaw.filter((agent) => branchSelections.some((branch) => agentMatchesLocation(agent, branch)))
        : allAgentsRaw;
      return dedupeEgyptResubmissionRecords(branchFiltered, (record) => ({
        team: record.identity?.team,
        employeeId: record.identity?.employee_id || record.identity?.name,
        year: record.year,
        month: record.identity?.month,
        level: record.performance_level || 'Employee',
      }));
    },
    [allAgentsRaw, branchSelections, isMergedTeam, isCallCenterParent],
  );
  const matchesRouteTeam = useCallback((agentTeam: string | null | undefined) => {
    if (sourceTeams.length) {
      return sourceTeams.some((source) => sameTeam(agentTeam, source));
    }
    return !teamName || sameTeam(agentTeam, teamName);
  }, [sourceTeams, teamName]);
  const egyptTeamOptions = useMemo(() => {
    const labels = new Set<string>();
    allAgents.forEach((agent) => {
      if (!isRcmGroupTeam(agent.identity.team, 'offshore_egy', agent.region ?? agent.identity.region)) return;
      const label = egyptRcmTeamValue(agent.identity.team);
      if (!label || label.toLowerCase() === 'rcm') return;
      labels.add(label);
    });
    return [...labels].sort((left, right) => egyptRcmTeamLabel(left).localeCompare(egyptRcmTeamLabel(right)));
  }, [allAgents]);

  const periodAgents = sourceTeams.length
    ? allAgents.filter((agent) => matchesRouteTeam(agent.identity.team))
    : allAgents;
  const periodTeamName = sourceTeams.length ? null : teamName;
  const availableTeamPeriods = resolveAvailableTeamPeriods(periodAgents, periodTeamName);
  const dashboardMonths = teamId === 'all' ? uniqueMonths : resolveTeamMonths(periodAgents, periodTeamName);

  const latestMonth = dashboardMonths[dashboardMonths.length - 1] || '';
  const headcountMonth = month === 'All' ? latestMonth : month;
  const displayTotalAgents = hookTotalAgents;
  const headcountNote = headcountMonth
    ? `${month === 'All' ? 'Latest headcount' : 'Headcount'} · ${headcountMonth}`
    : 'Headcount unavailable';
  const { getActionsForEmployee, getAllActions } = useActionStore();


  useEffect(() => {
    apiFetch<{ success: boolean; data: TeamWeightConfig[] }>('/api/settings/weights')
      .then((res) => {
        if (res?.success && Array.isArray(res.data)) {
          setWeightsList(res.data);
          if (import.meta.env.DEV) {
            res.data.forEach((w) => {
              const scopes = w.scopes && w.scopes.length > 0 ? w.scopes : [{ position: null, weights: w.weights }];
              scopes.forEach((scope) => {
                const weightsObj = scope.weights || {};
                const sum = Object.values(weightsObj).reduce((acc, val) => acc + val, 0);
                if (Object.keys(weightsObj).length > 0 && Math.abs(sum - 1.0) > 0.001) {
                  console.warn(
                    `[Team Weight Validation] Team "${w.team}"${scope.position ? ` (${scope.position})` : ''} weights sum to ${(sum * 100).toFixed(1)}%, expected 100%!`,
                    weightsObj
                  );
                }
              });
            });
          }
        }
      })
      .catch(() => { });
  }, [role]);

  // Smart Employee Roster view state
  const [rosterView, setRosterView] = useState<'top_bottom' | 'all'>('all');

  // Previous month's data for trend calculation
  const prevRows = useMemo(() => {
    const map = new Map<string, { score: number }>();
    if (!prevPeriodKey) return map;

    let prevAgents = previousPeriodAgents.filter((a) => {
      if (isCallCenterParent && callCenterChannel !== 'all' && !isCallCenterChannelTeam(a.identity.team, callCenterChannel)) return false;
      return matchesRouteTeam(a.identity.team);
    });

    if (location !== 'all') {
      prevAgents = prevAgents.filter((a) => agentMatchesLocation(a, location));
    }

      prevAgents.forEach((agent) => {
      const id = agent.identity.employee_id;
      const rowWeights = weightsList.find((w) => matchesTeamConfig({ team: String(w.team || w.db_name || w.name || ''), weights: w.weights }, String(agent.identity.team || '')))?.weights;
      const score = resolveDisplayScore(agent, rowWeights);
      if (id) {
        map.set(id, { score });
      }
    });

    return map;
  }, [prevPeriodKey, previousPeriodAgents, matchesRouteTeam, location, weightsList, isCallCenterParent, callCenterChannel]);

  // Table state
  const [search, setSearch] = useState('');
  const [sortCol, setSortCol] = useState<'score' | 'name' | 'status'>('score');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [modalEmployee, setModalEmployee] = useState<TeamAgentRow | null>(null);
  const handlePreApprovalsWorkflowChange = useCallback((workflow: PreApprovalsWorkflowFilter) => {
    setPreApprovalsWorkflow(workflow);
    setPage(1);
  }, [setPreApprovalsWorkflow, setPage]);
  const handleCallCenterChannelChange = useCallback((channel: CallCenterChannelFilter) => {
    setCallCenterChannel(channel);
    setPage(1);
  }, [setCallCenterChannel, setPage]);
  const handleRcmDomainChange = useCallback((domain: RcmDomainFilter) => {
    setRcmDomain(domain);
    setPage(1);
  }, [setRcmDomain, setPage]);
  const handleRcmGroupChange = useCallback((group: RcmGroupFilter) => {
    setRcmGroup(group, { clearDomain: true });
    setPage(1);
  }, [setRcmGroup, setPage]);
  const handleEgyTeamChange = useCallback((team: string) => {
    setEgyTeam(team);
    setPage(1);
  }, [setEgyTeam, setPage]);

  const matchesPresentationScope = useCallback((agent: AgentRecord) => {
    if (isRcmParent && rcmGroup !== 'all' && !isRcmGroupTeam(agent.identity.team, rcmGroup, agent.region ?? agent.identity.region)) return false;
    if (isRcmParent && rcmGroup === 'offshore_egy' && egyTeam && !sameEgyptRcmTeam(agent.identity.team, egyTeam)) return false;
    if (isRcmParent && rcmDomain !== 'all' && !isRcmDomainTeam(agent.identity.team, rcmDomain)) return false;
    if ((isPreApprovalsParent || (isRcmParent && rcmDomain === 'pre_approvals'))
      && preApprovalsWorkflow !== 'all'
      && !isPreApprovalsWorkflowTeam(agent.identity.team, preApprovalsWorkflow)) return false;
    if (isCallCenterParent && callCenterChannel !== 'all' && !isCallCenterChannelTeam(agent.identity.team, callCenterChannel)) return false;
    return true;
  }, [isRcmParent, rcmGroup, egyTeam, rcmDomain, isPreApprovalsParent, preApprovalsWorkflow, isCallCenterParent, callCenterChannel]);

  const presentationRows = useMemo(
    () => (rows || []).filter((row) => matchesPresentationScope(row.raw)),
    [rows, matchesPresentationScope],
  );
  const callCenterPositionRows = useMemo(
    () => (isCallCenterAggregate
      ? presentationRows.filter((row) => isExactDepartmentTeam(row.raw.identity.team ?? row.team, CALL_CENTER_TEAM))
      : []),
    [isCallCenterAggregate, presentationRows],
  );
  const rcmPositionRows = useMemo(
    () => (isRcmParent && rcmDomain === 'all'
      ? presentationRows.filter((row) => isExactDepartmentTeam(row.raw.identity.team ?? row.team, RCM_TEAM))
      : []),
    [isRcmParent, rcmDomain, presentationRows],
  );
  const rosterSource = isCallCenterAggregate ? callCenterPositionRows : presentationRows;
  const callCenterPositionView = useMemo(
    () => positionDepartmentView(callCenterPositionRows, callCenterPositionConfig, location),
    [callCenterPositionRows, callCenterPositionConfig, location],
  );
  const rcmPositionView = useMemo(
    () => positionDepartmentView(rcmPositionRows, rcmPositionConfig, location),
    [rcmPositionRows, rcmPositionConfig, location],
  );

  const activeMonth = month === 'All'
    ? (dashboardMonths[dashboardMonths.length - 1] || 'January')
    : month;
  const activeMonthName = reportingMonthName(activeMonth) ?? activeMonth;

  const previousTeamAgents = useMemo(() => {
    if (!prevPeriodKey) return [];
    return previousPeriodAgents.filter((agent) => {
      if (!matchesRouteTeam(agent.identity.team)) return false;
      if (!matchesPresentationScope(agent)) return false;
      return location === 'all' || agentMatchesLocation(agent, location);
    });
  }, [prevPeriodKey, previousPeriodAgents, matchesRouteTeam, location, matchesPresentationScope]);
  const historicalTeamAgents = useMemo(
    () => allAgents.filter((agent) => {
      if (!matchesRouteTeam(agent.identity.team)) return false;
      if (!matchesPresentationScope(agent)) return false;
      return location === 'all' || agentMatchesLocation(agent, location);
    }),
    [allAgents, matchesRouteTeam, location, matchesPresentationScope],
  );
  const weightsTeamName = (isCallCenterParent && callCenterChannel !== 'all')
    || (isPreApprovalsParent && preApprovalsWorkflow !== 'all')
    || (isRcmParent && workflowConfigTeam && (rcmDomain !== 'all' || (rcmGroup === 'offshore_egy' && Boolean(egyTeam))))
    ? workflowConfigTeam
    : scopedTeamName || teamName || '';
  const activeTeamWeights = useMemo(
    () => weightsList.find((weightConfig) => matchesTeamConfig(
      {
        team: String(weightConfig.team || weightConfig.db_name || weightConfig.name || ''),
        weights: weightConfig.weights,
      },
      weightsTeamName,
    ))?.weights,
    [weightsList, weightsTeamName],
  );
  const teamKpiAnalysis = useMemo(
    () => {
      if ((isPreApprovalsParent && preApprovalsWorkflow === 'all')
        || (isCallCenterParent && callCenterChannel === 'all')
        || (isRcmParent && !egyTeam && (rcmDomain === 'all' || (rcmDomain === 'pre_approvals' && preApprovalsWorkflow === 'all' && rcmGroup !== 'offshore_egy')))) return [];
      return buildTeamKpiAnalysis(
        presentationRows.map((row) => row.raw).filter((record) => record.identity.month === activeMonthName),
        previousTeamAgents,
        {
          includeNoShow: isCallCenterView,
          includeAht: scoredTeamId === 'outbound',
          location,
          teamWeights: activeTeamWeights,
          teamConfig,
          baselineRecords: historicalTeamAgents,
        },
      );
    },
    [presentationRows, previousTeamAgents, historicalTeamAgents, activeMonthName, isCallCenterView, scoredTeamId, location, activeTeamWeights, teamConfig, isPreApprovalsParent, preApprovalsWorkflow, isCallCenterParent, callCenterChannel, isRcmParent, rcmDomain, rcmGroup, egyTeam],
  );
  const callCenterChannelKpiAnalysis = useMemo(
    () => {
      if (!isCallCenterAggregate) return [];

      return (['inbound', 'outbound'] as const).map((channel) => {
        const channelTeam = channel === 'inbound' ? 'Inbound' : 'Outbound';
        const currentRecords = presentationRows
          .map((row) => row.raw)
          .filter((record) => record.identity.month === activeMonthName && callCenterChannelForTeam(record.identity.team) === channel);
        const previousRecords = previousTeamAgents.filter((agent) => callCenterChannelForTeam(agent.identity.team) === channel);
        const baselineRecords = historicalTeamAgents.filter((agent) => callCenterChannelForTeam(agent.identity.team) === channel);
        const teamWeights = weightsList.find((weightConfig) => matchesTeamConfig(
          {
            team: String(weightConfig.team || weightConfig.db_name || weightConfig.name || ''),
            weights: weightConfig.weights,
          },
          channelTeam,
        ))?.weights;

        return {
          channel,
          analyses: buildTeamKpiAnalysis(currentRecords, previousRecords, {
            includeNoShow: true,
            includeAht: channel === 'outbound',
            location,
            teamWeights,
            teamConfig: channel === 'inbound' ? inboundTeamConfig : outboundTeamConfig,
            baselineRecords,
          }),
        };
      });
    },
    [activeMonthName, historicalTeamAgents, inboundTeamConfig, isCallCenterAggregate, location, outboundTeamConfig, previousTeamAgents, presentationRows, weightsList],
  );

  const insightYear = useMemo(() => {
    const parsed = parseReportingSelector(monthSelector);
    if (parsed.kind === 'exact') return parsed.year;
    const currentRowYear = (rows || []).find((row) => row.raw.year)?.raw.year;
    if (currentRowYear) return currentRowYear;
    return allAgents.find((agent) =>
      agent.identity.month === activeMonthName && matchesRouteTeam(agent.identity.team) && agent.year
    )?.year;
  }, [rows, allAgents, activeMonthName, matchesRouteTeam, monthSelector]);
  const insightPeriodKey = insightYear && MONTH_NUMBER[activeMonthName]
    ? `${insightYear}-${String(MONTH_NUMBER[activeMonthName]).padStart(2, '0')}`
    : undefined;
  const canViewTeamInsights = ['Admin', 'General Manager', 'Manager', 'Executive'].includes(role || '');
  const teamInsightsQuery = useInsightsWorkspace(
    {
      periodKey: insightPeriodKey,
      team: scopedTeamName || undefined,
      region: region === 'All' ? undefined : region,
      performanceLevel: performanceLevel === 'All' ? undefined : performanceLevel,
    },
    {
      enabled: canViewTeamInsights
        && !isTeamAccessRestricted
        && !hasBalancedScorecard
        && teamKpiAnalysis.length === 0
        && !!teamName
        && !!insightPeriodKey,
      view: 'priority',
    },
  );
  const teamPerformanceInsights = useMemo(
    () => (teamInsightsQuery.data?.priority_insights || []).filter((insight) =>
      !insight.team || matchesRouteTeam(insight.team)
    ),
    [teamInsightsQuery.data?.priority_insights, matchesRouteTeam],
  );
  const allActions = getAllActions();
  const teamActionsThisMonth = useMemo(() => {
    const agentIds = new Set(presentationRows.map((row) => row.id));
    return allActions.filter(act => agentIds.has(act.employee_id) && act.month === activeMonth);
  }, [allActions, presentationRows, activeMonth]);

  const [teamAction, setTeamAction] = useState<string>('');
  const [isEditingAction, setIsEditingAction] = useState<boolean>(false);
  const [actionInput, setActionInput] = useState<string>('');
  const [savingAction, setSavingAction] = useState<boolean>(false);
  const [teamActionSaveError, setTeamActionSaveError] = useState<{
    message: string;
    requestId: string | null;
  } | null>(null);

  useEffect(() => {
    const fetchTeamAction = async () => {
      try {
        const result = await apiFetch<{ success: boolean; data?: { overall_action: string } }>(
          `/api/team-actions/?team_id=${requestedTeamId}&month=${activeMonth}&year=${insightYear}`
        );
        if (result.success && result.data) {
          setTeamAction(result.data.overall_action);
          setActionInput(result.data.overall_action);
        } else {
          setTeamAction('');
          setActionInput('');
        }
      } catch (err) {
        console.error('Failed to fetch team action', err);
        setTeamAction('');
        setActionInput('');
      }
    };
    if (requestedTeamId && requestedTeamId !== 'all' && insightYear) {
      fetchTeamAction();
    }
  }, [requestedTeamId, activeMonth, insightYear]);

  const handleSaveTeamAction = async () => {
    setSavingAction(true);
    setTeamActionSaveError(null);
    try {
      const result = await apiFetch<{ success: boolean; message?: string }>(
        '/api/team-actions/',
        {
          method: 'POST',
          body: JSON.stringify({
            team_id: requestedTeamId,
            month: activeMonth,
            year: insightYear,
            overall_action: actionInput,
          }),
        }
      );
      if (result.success) {
        setTeamAction(actionInput);
        setIsEditingAction(false);
        setTeamActionSaveError(null);
      } else {
        setTeamActionSaveError({
          message: result.message || 'Please try again. Your text is still in the editor.',
          requestId: null,
        });
      }
    } catch (err) {
      console.error('Failed to save team action', err);
      const rawMessage = err instanceof Error ? err.message : '';
      const requestId = rawMessage.match(/Reference:\s*([\da-f-]+)/i)?.[1] ?? null;
      const message = rawMessage.replace(/\s*Reference:\s*[\da-f-]+/i, '').trim();
      setTeamActionSaveError({
        message: requestId
          ? 'Your text is still here. Retry in a moment. If it keeps failing, share this reference with IT.'
          : message || 'Your text is still here. Please try again.',
        requestId,
      });
    } finally {
      setSavingAction(false);
    }
  };

  // Team overall is calculated from pooled KPI totals, never by averaging
  // employee performance scores. Individual scores remain the source for the
  // roster and grade distribution only. Merged OP/IP Final is the exception
  // and keeps the employee-score average; its KPI cards still use pooled totals.
  // Approved individual scorebooks also use the saved employee-score average.
  // Call Center with a channel selected is one team, so its Avg Score is the
  // pooled total — the same number as the sum of the card contributions.
  const headlineScope = teamId === 'all'
    ? 'all-teams' as const
    : isMergedBranchTeam(resolvedTeamName)
      ? 'merged-branches' as const
      : 'pooled' as const;
  const getCanonicalTeamScore = useCallback((agents: AgentRecord[]) => (
    agents.some(usesStoredPeriodScore) ? null : calculateAggregatedTeamPerformance(agents, teamConfig, { location, preferConfiguredWeights: isMergedTeam })?.score ?? null
  ), [location, teamConfig, isMergedTeam]);
  const agentsForHeadline = useCallback((agents: AgentRecord[]) => {
    const sameMonth = agents.filter((record) => scoreMonthKey(record.identity.month || '') === scoreMonthKey(activeMonthName));
    return sameMonth.length > 0 ? sameMonth : agents;
  }, [activeMonthName]);
  const isPreApprovalsTeamName = sameEgyptRcmTeam(teamName, 'Pre-Approvals IP')
    || isPreApprovalsSubTeam(teamName);

  const getCallCenterThreeGroupSummary = useCallback((agents: AgentRecord[]) => {
    const inboundAgents = agents.filter((a) => callCenterChannelForTeam(a.identity.team) === 'inbound');
    const outboundAgents = agents.filter((a) => callCenterChannelForTeam(a.identity.team) === 'outbound');
    const supportAgents = agents.filter((a) => isExactDepartmentTeam(a.identity.team, CALL_CENTER_TEAM));

    const avgOf = (list: AgentRecord[]) => (
      list.length > 0
        ? list.reduce((sum, a) => sum + resolveDisplayScore(a, undefined), 0) / list.length
        : 0
    );

    const inbound = inboundAgents.length > 0
      ? channelBoardScore({
          agents: inboundAgents,
          config: inboundTeamConfig,
          employeeAverage: avgOf(inboundAgents),
          location,
          preferConfiguredWeights: isMergedTeam,
        })
      : null;
    const outbound = outboundAgents.length > 0
      ? channelBoardScore({
          agents: outboundAgents,
          config: outboundTeamConfig,
          employeeAverage: avgOf(outboundAgents),
          location,
          preferConfiguredWeights: isMergedTeam,
        })
      : null;
    const support = supportAgents.length > 0 ? avgOf(supportAgents) : null;

    return {
      inbound,
      outbound,
      support,
      overall: averagePrintedChannelScores([
        { score: inbound, count: inboundAgents.length },
        { score: outbound, count: outboundAgents.length },
        { score: support, count: supportAgents.length },
      ]),
    };
  }, [inboundTeamConfig, outboundTeamConfig, location, isMergedTeam]);

  // Channel cards use the same pooled headline as the team score inside that channel.
  // Support Positions uses the average of its support position employees, and the
  // department figure is the average of the 3 groups (Inbound, Outbound, Support Positions).
  const callCenterChannelScores = useMemo(() => {
    if (!isCallCenterAggregate) return undefined;
    const scoreFor = (channel: 'inbound' | 'outbound') => {
      const channelRows = presentationRows.filter((row) => callCenterChannelForTeam(row.raw.identity.team) === channel);
      if (channelRows.length === 0) return null;
      const agents = agentsForHeadline(channelRows.map((row) => row.raw));
      const employeeAverage = channelRows.reduce((sum, row) => sum + scoreForDisplay(row), 0) / channelRows.length;
      return channelBoardScore({
        agents,
        config: channel === 'inbound' ? inboundTeamConfig : outboundTeamConfig,
        employeeAverage,
        location,
        preferConfiguredWeights: isMergedTeam,
      });
    };
    const inbound = scoreFor('inbound');
    const outbound = scoreFor('outbound');
    const support = callCenterPositionRows.length > 0
      ? callCenterPositionRows.reduce((sum, row) => sum + scoreForDisplay(row), 0) / callCenterPositionRows.length
      : null;
    const inboundCount = presentationRows.filter((row) => callCenterChannelForTeam(row.raw.identity.team) === 'inbound').length;
    const outboundCount = presentationRows.filter((row) => callCenterChannelForTeam(row.raw.identity.team) === 'outbound').length;
    return {
      inbound,
      outbound,
      support,
      overall: averagePrintedChannelScores([
        { score: inbound, count: inboundCount },
        { score: outbound, count: outboundCount },
        { score: support, count: callCenterPositionRows.length },
      ]),
    };
  }, [isCallCenterAggregate, presentationRows, callCenterPositionRows, agentsForHeadline, inboundTeamConfig, outboundTeamConfig, location, isMergedTeam]);

  // Memoized current month aggregate performance score
  const calculatedAvgScore = useMemo(() => {
    if (isPreApprovalsTeamName) {
      const periodAgents = filterByReportingPeriod(allAgents, monthSelector === 'All' ? activeMonthName : monthSelector, (agent) => ({ month: agent.identity.month, year: agent.year }));
      const hossam = periodAgents.find((a) => isHossamRecord(a));
      if (hossam) {
        const s = Number(hossam.evaluation?.score);
        if (Number.isFinite(s)) return s;
      }
    }
    if (isCallCenterAggregate && callCenterChannelScores?.overall != null) {
      return callCenterChannelScores.overall;
    }
    const teamAgents = agentsForHeadline(presentationRows.map((row) => row.raw));
    return headlineTeamScore({
      scope: headlineScope,
      employeeAverage: hookAvgScore,
      pooledScore: getCanonicalTeamScore(teamAgents),
      appliedPin: recordsUseAppliedPin(teamAgents),
    });
  }, [isPreApprovalsTeamName, allAgents, activeMonthName, monthSelector, isCallCenterAggregate, callCenterChannelScores, headlineScope, agentsForHeadline, getCanonicalTeamScore, hookAvgScore, presentationRows]);

  const calculatedPrevAvgScore = useMemo(() => {
    if (isPreApprovalsTeamName && prevPeriodKey) {
      const hossam = previousPeriodAgents.find((a) => isHossamRecord(a));
      if (hossam) {
        const s = Number(hossam.evaluation?.score);
        if (Number.isFinite(s)) return s;
      }
    }
    if (isCallCenterAggregate && prevPeriodKey) {
      return getCallCenterThreeGroupSummary(previousTeamAgents).overall ?? prevAvgScore;
    }
    if (headlineScope !== 'pooled' || !prevPeriodKey) return prevAvgScore;
    return displayedTeamScore(
      getCanonicalTeamScore(previousTeamAgents),
      prevAvgScore,
      recordsUseAppliedPin(previousTeamAgents),
    );
  }, [isPreApprovalsTeamName, previousPeriodAgents, isCallCenterAggregate, prevPeriodKey, getCallCenterThreeGroupSummary, headlineScope, getCanonicalTeamScore, prevAvgScore, previousTeamAgents]);

  // Compute metrics dynamically for the current month
  const metrics = useMemo(() => {
    return {
      totalAgents: displayTotalAgents,
      avgScore: calculatedAvgScore,
      classCounts: hookClassCounts,
      pctAB: hookPctAB,
      pctDE: hookPctDE,
      uniqueTeamCount: hookUniqueTeamCount || new Set((rows || []).map((row) => row.team)).size,
    };
  }, [displayTotalAgents, calculatedAvgScore, hookClassCounts, hookPctAB, hookPctDE, hookUniqueTeamCount, rows]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    console.debug('performance_summary', {
      month,
      region,
      branch: location,
      recordsUsed: metrics.totalAgents,
      uniqueTeams: [...new Set((rows || []).map((row) => row.team))],
      uniqueTeamCount: metrics.uniqueTeamCount,
      averageScore: metrics.avgScore,
      classABCount: metrics.classCounts.A + metrics.classCounts.B,
      classABPercentage: metrics.pctAB,
      classDECount: metrics.classCounts.D + metrics.classCounts.E,
      classDEPercentage: metrics.pctDE,
    });
  }, [month, region, location, metrics, rows]);

  // Compute call center metrics for the current month
  const teamMetrics = useMemo(() => {
    const filteredAgents = presentationRows;

    let totalBookings = 0;
    let totalAttended = 0;
    let totalCallsHandled = 0;
    let totalInboundCalls = 0;
    let totalAbandoned = 0;
    let totalAHTSeconds = 0;
    let totalReachability = 0;
    let agentsWithReachability = 0;
    let totalUTZ = 0;
    let agentsWithUTZ = 0;

    let totalSubmission = 0;
    let agentsWithSubmission = 0;
    let totalRejection = 0;
    let agentsWithRejection = 0;
    let totalError = 0;
    let agentsWithError = 0;

    let totalOPCensus = 0;
    let agentsWithOPCensus = 0;
    let totalOPRevenue = 0;
    let agentsWithOPRevenue = 0;
    let totalIPCensus = 0;
    let agentsWithIPCensus = 0;
    let totalIPRevenue = 0;
    let agentsWithIPRevenue = 0;
    let totalActivity = 0;
    let agentsWithActivity = 0;
    let totalTotalCensus = 0;
    let agentsWithTotalCensus = 0;
    let totalTotalRevenue = 0;
    let agentsWithTotalRevenue = 0;

    let salesOPCensusActual = 0;
    let salesOPCensusTarget = 0;
    let salesOPRevenueActual = 0;
    let salesOPRevenueTarget = 0;
    let salesIPCensusActual = 0;
    let salesIPCensusTarget = 0;
    let salesIPRevenueActual = 0;
    let salesIPRevenueTarget = 0;
    let salesTotalCensusActual = 0;
    let salesTotalCensusTarget = 0;
    let salesTotalRevenueActual = 0;
    let salesTotalRevenueTarget = 0;
    let salesActivityActual = 0;
    let salesActivityTarget = 0;

    filteredAgents.forEach((agent) => {
      const rawAgent = agent.raw;
      if (!rawAgent) return;

      const geoB = rawAgent.geo?.bookings || { dubai: 0, sharjah: 0, ajman: 0, clinics: 0 };
      const geoA = rawAgent.geo?.attended || { dubai: 0, sharjah: 0, ajman: 0, clinics: 0 };

      totalBookings += getGeoValue(geoB, location);
      totalAttended += getGeoValue(geoA, location);

      const calls = rawAgent.calls || { total_handled: 0, inbound: 0, abandoned: 0, aht_raw: '00:00:00' };
      totalCallsHandled += calls.total_handled;
      totalInboundCalls += inboundCallCount(rawAgent);
      totalAbandoned += calls.abandoned;

      totalAHTSeconds += parseAHTtoSeconds(calls.aht_raw || '00:00:00');

      const actual = rawAgent.actual || {};
      if (actual.reachability_rate !== undefined) {
        totalReachability += actual.reachability_rate;
        agentsWithReachability++;
      }

      if (actual.utz_rate !== undefined && actual.utz_rate > 0) {
        totalUTZ += actual.utz_rate;
        agentsWithUTZ++;
      }

      if (actual.submission_rate !== undefined) {
        totalSubmission += actual.submission_rate;
        agentsWithSubmission++;
      }

      if (actual.rejection_rate !== undefined) {
        totalRejection += actual.rejection_rate;
        agentsWithRejection++;
      }

      if (actual.initial_error_rate !== undefined) {
        totalError += actual.initial_error_rate;
        agentsWithError++;
      }

      // Sales achievements mapping
      const ach = rawAgent.achievement || {};
      if (ach.op_census_ach !== undefined && ach.op_census_ach > 0) {
        totalOPCensus += ach.op_census_ach;
        agentsWithOPCensus++;
      } else if (rawAgent.raw_data?.['OPCensusAch%'] !== undefined) {
        totalOPCensus += parseFloat(rawAgent.raw_data['OPCensusAch%']) / 100.0 || 0; // fallback if percent
        agentsWithOPCensus++;
      }

      if (ach.op_revenue_ach !== undefined && ach.op_revenue_ach > 0) {
        totalOPRevenue += ach.op_revenue_ach;
        agentsWithOPRevenue++;
      }

      if (ach.ip_census_ach !== undefined && ach.ip_census_ach > 0) {
        totalIPCensus += ach.ip_census_ach;
        agentsWithIPCensus++;
      }

      if (ach.ip_revenue_ach !== undefined && ach.ip_revenue_ach > 0) {
        totalIPRevenue += ach.ip_revenue_ach;
        agentsWithIPRevenue++;
      }

      if (ach.activity_ach !== undefined && ach.activity_ach > 0) {
        totalActivity += ach.activity_ach;
        agentsWithActivity++;
      }

      if (rawAgent.raw_data?.['Total Census Ach%'] !== undefined) {
        totalTotalCensus += parseFloat(rawAgent.raw_data['Total Census Ach%']) / 100.0 || 0;
        agentsWithTotalCensus++;
      } else {
        const act = parseFloat(rawAgent.raw_data?.['A.Total Census'] ?? '0') || 0;
        const tgt = parseFloat(rawAgent.raw_data?.['T.Total Census'] ?? '0') || 0;
        if (tgt > 0) {
          totalTotalCensus += act / tgt;
          agentsWithTotalCensus++;
        }
      }

      if (rawAgent.raw_data?.['Total Revenue Ach%'] !== undefined) {
        totalTotalRevenue += parseFloat(rawAgent.raw_data['Total Revenue Ach%']) / 100.0 || 0;
        agentsWithTotalRevenue++;
      } else {
        const act = parseFloat(rawAgent.raw_data?.['A.Total Revenue'] ?? '0') || 0;
        const tgt = parseFloat(rawAgent.raw_data?.['T.Total Revenue'] ?? '0') || 0;
        if (tgt > 0) {
          totalTotalRevenue += act / tgt;
          agentsWithTotalRevenue++;
        }
      }

      // Sales actual volumes mapping
      if (rawAgent.raw_data) {
        const rd = rawAgent.raw_data;
        salesOPCensusActual += parseFloat(rd['A.OPCensus']) || 0;
        salesOPCensusTarget += parseFloat(rd['T.OPCensus']) || 0;

        salesOPRevenueActual += parseFloat(rd['A.OPRevenue']) || 0;
        salesOPRevenueTarget += parseFloat(rd['T.OPRevenue']) || 0;

        salesIPCensusActual += parseFloat(rd['A.IPCensus']) || 0;
        salesIPCensusTarget += parseFloat(rd['T.IPCensus']) || 0;

        salesIPRevenueActual += parseFloat(rd['A.IPRevenue']) || 0;
        salesIPRevenueTarget += parseFloat(rd['T.IPRevenue']) || 0;

        salesTotalCensusActual += (parseFloat(rd['A.OPCensus']) || 0) + (parseFloat(rd['A.IPCensus']) || 0);
        salesTotalCensusTarget += (parseFloat(rd['T.OPCensus']) || 0) + (parseFloat(rd['T.IPCensus']) || 0);

        salesTotalRevenueActual += (parseFloat(rd['A.OPRevenue']) || 0) + (parseFloat(rd['A.IPRevenue']) || 0);
        salesTotalRevenueTarget += (parseFloat(rd['T.OPRevenue']) || 0) + (parseFloat(rd['T.IPRevenue']) || 0);
        
        salesActivityActual += (parseFloat(rd['A.ClinicActivity/AgentActivity']) || 0) +
                               (parseFloat(rd['A.CorporateActivity(HealthCheckup)']) || 0) +
                               (parseFloat(rd['A.CBDTour']) || 0) +
                               (parseFloat(rd['A.ReqularVisits']) || 0);

        salesActivityTarget += (parseFloat(rd['T.ClinicActivity/AgentActivity']) || 0) +
                               (parseFloat(rd['T.CorporateActivity(HealthCheckup)']) || 0) +
                               (parseFloat(rd['T.CBDTour']) || 0) +
                               (parseFloat(rd['T.ReqularVisits']) || 0);
      }

    });

    const currentRecords = filteredAgents.map((agent) => agent.raw);
    const configuredKpis = calculateAggregatedTeamPerformance(
      currentRecords,
      teamConfig,
      { location, preferConfiguredWeights: isMergedTeam },
    )?.kpis ?? aggregateConfiguredTeamKpis(currentRecords, teamConfig, { location, preferConfiguredWeights: isMergedTeam });
    const dynamicKpis = [...configuredKpis.values()];
    const bookingCR = isEgyptInbound
      ? inboundBookingPercent(totalBookings, totalInboundCalls)
      : configuredKpiPercent(configuredKpis, 'Booking Rate')
        ?? (totalCallsHandled > 0 ? (totalBookings / totalCallsHandled) * 100 : 0);
    const attendCR = configuredKpiPercent(configuredKpis, 'Attendance Rate')
      ?? (totalBookings > 0 ? (totalAttended / totalBookings) * 100 : 0);

    const configuredAhtMinutes = configuredKpiActual(configuredKpis, 'AHT (Handle Time)');
    const avgAHTSec = configuredAhtMinutes !== undefined
      ? configuredAhtMinutes * 60
      : filteredAgents.length > 0 ? totalAHTSeconds / filteredAgents.length : 0;
    const avgAHT = formatSecondsToMMSS(avgAHTSec);

    const abandonRate = configuredKpiPercent(configuredKpis, 'Abandon Rate')
      ?? (totalCallsHandled > 0 ? (totalAbandoned / totalCallsHandled) * 100 : 0);
    const reachabilityRate = configuredKpiPercent(configuredKpis, 'Reachability')
      ?? (agentsWithReachability > 0 ? (totalReachability / agentsWithReachability) * 100 : 0);
    const utzRate = agentsWithUTZ > 0 ? (totalUTZ / agentsWithUTZ) * 100 : 0;
    const hasUtz = agentsWithUTZ > 0;

    const preApprovalsIpMetrics = teamId === 'pre-approvals'
      ? aggregatePreApprovalsIpMetrics(filteredAgents.map((agent) => agent.raw))
      : null;
    const submissionRate = configuredKpiPercent(configuredKpis, 'Submission Rate')
      ?? preApprovalsIpMetrics?.submissionRate
      ?? (agentsWithSubmission > 0 ? (totalSubmission / agentsWithSubmission) * 100 : 0);
    const rejectionRate = configuredKpiPercent(configuredKpis, 'Rejection Rate')
      ?? preApprovalsIpMetrics?.rejectionRate
      ?? (agentsWithRejection > 0 ? (totalRejection / agentsWithRejection) * 100 : 0);
    const errorRate = configuredKpiPercent(configuredKpis, 'Initial Error Rate')
      ?? preApprovalsIpMetrics?.errorRate
      ?? (agentsWithError > 0 ? (totalError / agentsWithError) * 100 : 0);

    const opCensusRate = configuredKpiPercent(configuredKpis, 'OP Census Ach') ?? (salesOPCensusTarget > 0 ? (salesOPCensusActual / salesOPCensusTarget) * 100 : (agentsWithOPCensus > 0 ? (totalOPCensus / agentsWithOPCensus) * 100 : 0));
    const opRevenueRate = configuredKpiPercent(configuredKpis, 'OP Revenue Ach') ?? (salesOPRevenueTarget > 0 ? (salesOPRevenueActual / salesOPRevenueTarget) * 100 : (agentsWithOPRevenue > 0 ? (totalOPRevenue / agentsWithOPRevenue) * 100 : 0));
    const ipCensusRate = configuredKpiPercent(configuredKpis, 'IP Census Ach') ?? (salesIPCensusTarget > 0 ? (salesIPCensusActual / salesIPCensusTarget) * 100 : (agentsWithIPCensus > 0 ? (totalIPCensus / agentsWithIPCensus) * 100 : 0));
    const ipRevenueRate = configuredKpiPercent(configuredKpis, 'IP Revenue Ach') ?? (salesIPRevenueTarget > 0 ? (salesIPRevenueActual / salesIPRevenueTarget) * 100 : (agentsWithIPRevenue > 0 ? (totalIPRevenue / agentsWithIPRevenue) * 100 : 0));
    const activityRate = configuredKpiPercent(configuredKpis, 'Activity Score') ?? (salesActivityTarget > 0 ? (salesActivityActual / salesActivityTarget) * 100 : (agentsWithActivity > 0 ? (totalActivity / agentsWithActivity) * 100 : 0));
    const totalCensusRate = salesTotalCensusTarget > 0 ? (salesTotalCensusActual / salesTotalCensusTarget) * 100 : (agentsWithTotalCensus > 0 ? (totalTotalCensus / agentsWithTotalCensus) * 100 : 0);
    const totalRevenueRate = salesTotalRevenueTarget > 0 ? (salesTotalRevenueActual / salesTotalRevenueTarget) * 100 : (agentsWithTotalRevenue > 0 ? (totalTotalRevenue / agentsWithTotalRevenue) * 100 : 0);

    // Funnel data
    const bookingCalls = isEgyptInbound ? totalInboundCalls : totalCallsHandled;
    const funnelData = {
      calls: bookingCalls,
      bookings: totalBookings,
      attended: totalAttended,
      callToBookingRate: bookingCalls > 0 ? totalBookings / bookingCalls : 0,
      bookingToAttendRate: totalBookings > 0 ? totalAttended / totalBookings : 0,
    };

    return {
      bookingCR,
      attendCR,
      avgAHT,
      avgAHTSec,
      abandonRate,
      reachabilityRate,
      funnelData,
      totalBookings,
      totalAttended,
      totalCallsHandled,
      totalAbandoned,
      utzRate,
      hasUtz,
      submissionRate,
      rejectionRate,
      errorRate,
      rejectionWeight: preApprovalsIpMetrics?.rejectionWeight,
      rejectionContribution: preApprovalsIpMetrics?.rejectionContribution,
      errorWeight: preApprovalsIpMetrics?.errorWeight,
      errorContribution: preApprovalsIpMetrics?.errorContribution,
      submissionWeight: preApprovalsIpMetrics?.submissionWeight,
      submissionContribution: preApprovalsIpMetrics?.submissionContribution,
      opCensusRate,
      opRevenueRate,
      ipCensusRate,
      ipRevenueRate,
      activityRate,
      totalCensusRate,
      totalRevenueRate,
      salesOPCensusActual,
      salesOPCensusTarget,
      salesOPRevenueActual,
      salesOPRevenueTarget,
      salesIPCensusActual,
      salesIPCensusTarget,
      salesIPRevenueActual,
      salesIPRevenueTarget,
      salesTotalCensusActual,
      salesTotalCensusTarget,
      salesTotalRevenueActual,
      salesTotalRevenueTarget,
      salesActivityActual,
      salesActivityTarget,
      dynamicKpis,
    };
  }, [presentationRows, location, teamId, teamConfig, isMergedTeam, isEgyptInbound]);

  // Compute call center metrics for the previous month (for MoM delta calculation)
  const prevTeamMetrics = useMemo(() => {
    if (!prevPeriodKey) return null;

    let prevAgents = previousPeriodAgents.filter((a) => {
      if (isCallCenterParent && callCenterChannel !== 'all' && !isCallCenterChannelTeam(a.identity.team, callCenterChannel)) return false;
      return matchesRouteTeam(a.identity.team);
    });

    if (location !== 'all') {
      prevAgents = prevAgents.filter((a) => agentMatchesLocation(a, location));
    }

    let totalBookings = 0;
    let totalAttended = 0;
    let totalCallsHandled = 0;
    let totalInboundCalls = 0;
    let totalAbandoned = 0;
    let totalAHTSeconds = 0;
    let totalReachability = 0;
    let agentsWithReachability = 0;
    let totalUTZ = 0;
    let agentsWithUTZ = 0;

    let totalOPCensus = 0;
    let agentsWithOPCensus = 0;
    let totalOPRevenue = 0;
    let agentsWithOPRevenue = 0;
    let totalIPCensus = 0;
    let agentsWithIPCensus = 0;
    let totalIPRevenue = 0;
    let agentsWithIPRevenue = 0;
    let totalActivity = 0;
    let agentsWithActivity = 0;
    let totalSubmission = 0;
    let agentsWithSubmission = 0;
    let totalRejection = 0;
    let agentsWithRejection = 0;
    let totalError = 0;
    let agentsWithError = 0;
    let totalTotalCensus = 0;
    let agentsWithTotalCensus = 0;
    let totalTotalRevenue = 0;
    let agentsWithTotalRevenue = 0;

    let salesOPCensusActual = 0;
    let salesOPCensusTarget = 0;
    let salesOPRevenueActual = 0;
    let salesOPRevenueTarget = 0;
    let salesIPCensusActual = 0;
    let salesIPCensusTarget = 0;
    let salesIPRevenueActual = 0;
    let salesIPRevenueTarget = 0;
    let salesTotalCensusActual = 0;
    let salesTotalCensusTarget = 0;
    let salesTotalRevenueActual = 0;
    let salesTotalRevenueTarget = 0;
    let salesActivityActual = 0;
    let salesActivityTarget = 0;

    prevAgents.forEach((agent) => {
      const geoB = agent.geo?.bookings || { dubai: 0, sharjah: 0, ajman: 0, clinics: 0 };
      const geoA = agent.geo?.attended || { dubai: 0, sharjah: 0, ajman: 0, clinics: 0 };

      totalBookings += getGeoValue(geoB, location);
      totalAttended += getGeoValue(geoA, location);

      const calls = agent.calls || { total_handled: 0, inbound: 0, abandoned: 0, aht_raw: '00:00:00' };
      totalCallsHandled += calls.total_handled;
      totalInboundCalls += inboundCallCount(agent);
      totalAbandoned += calls.abandoned;

      totalAHTSeconds += parseAHTtoSeconds(calls.aht_raw || '00:00:00');

      const actual = agent.actual || {};
      if (actual.reachability_rate !== undefined) {
        totalReachability += actual.reachability_rate;
        agentsWithReachability++;
      }

      if (actual.utz_rate !== undefined && actual.utz_rate > 0) {
        totalUTZ += actual.utz_rate;
        agentsWithUTZ++;
      }

      if (actual.submission_rate !== undefined) {
        totalSubmission += actual.submission_rate;
        agentsWithSubmission++;
      }

      if (actual.rejection_rate !== undefined) {
        totalRejection += actual.rejection_rate;
        agentsWithRejection++;
      }

      if (actual.initial_error_rate !== undefined) {
        totalError += actual.initial_error_rate;
        agentsWithError++;
      }

      // Sales achievements mapping
      const ach = agent.achievement || {};
      if (ach.op_census_ach !== undefined && ach.op_census_ach > 0) {
        totalOPCensus += ach.op_census_ach;
        agentsWithOPCensus++;
      }
      if (ach.op_revenue_ach !== undefined && ach.op_revenue_ach > 0) {
        totalOPRevenue += ach.op_revenue_ach;
        agentsWithOPRevenue++;
      }
      if (ach.ip_census_ach !== undefined && ach.ip_census_ach > 0) {
        totalIPCensus += ach.ip_census_ach;
        agentsWithIPCensus++;
      }
      if (ach.ip_revenue_ach !== undefined && ach.ip_revenue_ach > 0) {
        totalIPRevenue += ach.ip_revenue_ach;
        agentsWithIPRevenue++;
      }
      if (ach.activity_ach !== undefined && ach.activity_ach > 0) {
        totalActivity += ach.activity_ach;
        agentsWithActivity++;
      }

      if (agent.raw_data?.['Total Census Ach%'] !== undefined) {
        totalTotalCensus += parseFloat(agent.raw_data['Total Census Ach%']) / 100.0 || 0;
        agentsWithTotalCensus++;
      } else {
        const act = parseFloat(agent.raw_data?.['A.Total Census'] ?? '0') || 0;
        const tgt = parseFloat(agent.raw_data?.['T.Total Census'] ?? '0') || 0;
        if (tgt > 0) {
          totalTotalCensus += act / tgt;
          agentsWithTotalCensus++;
        }
      }

      if (agent.raw_data?.['Total Revenue Ach%'] !== undefined) {
        totalTotalRevenue += parseFloat(agent.raw_data['Total Revenue Ach%']) / 100.0 || 0;
        agentsWithTotalRevenue++;
      } else {
        const act = parseFloat(agent.raw_data?.['A.Total Revenue'] ?? '0') || 0;
        const tgt = parseFloat(agent.raw_data?.['T.Total Revenue'] ?? '0') || 0;
        if (tgt > 0) {
          totalTotalRevenue += act / tgt;
          agentsWithTotalRevenue++;
        }
      }

      // Sales actual volumes mapping
      if (agent.raw_data) {
        const rd = agent.raw_data;
        salesOPCensusActual += parseFloat(rd['A.OPCensus']) || 0;
        salesOPCensusTarget += parseFloat(rd['T.OPCensus']) || 0;

        salesOPRevenueActual += parseFloat(rd['A.OPRevenue']) || 0;
        salesOPRevenueTarget += parseFloat(rd['T.OPRevenue']) || 0;

        salesIPCensusActual += parseFloat(rd['A.IPCensus']) || 0;
        salesIPCensusTarget += parseFloat(rd['T.IPCensus']) || 0;

        salesIPRevenueActual += parseFloat(rd['A.IPRevenue']) || 0;
        salesIPRevenueTarget += parseFloat(rd['T.IPRevenue']) || 0;

        salesTotalCensusActual += (parseFloat(rd['A.OPCensus']) || 0) + (parseFloat(rd['A.IPCensus']) || 0);
        salesTotalCensusTarget += (parseFloat(rd['T.OPCensus']) || 0) + (parseFloat(rd['T.IPCensus']) || 0);

        salesTotalRevenueActual += (parseFloat(rd['A.OPRevenue']) || 0) + (parseFloat(rd['A.IPRevenue']) || 0);
        salesTotalRevenueTarget += (parseFloat(rd['T.OPRevenue']) || 0) + (parseFloat(rd['T.IPRevenue']) || 0);
        
        salesActivityActual += (parseFloat(rd['A.ClinicActivity/AgentActivity']) || 0) +
                               (parseFloat(rd['A.CorporateActivity(HealthCheckup)']) || 0) +
                               (parseFloat(rd['A.CBDTour']) || 0) +
                               (parseFloat(rd['A.ReqularVisits']) || 0);

        salesActivityTarget += (parseFloat(rd['T.ClinicActivity/AgentActivity']) || 0) +
                               (parseFloat(rd['T.CorporateActivity(HealthCheckup)']) || 0) +
                               (parseFloat(rd['T.CBDTour']) || 0) +
                               (parseFloat(rd['T.ReqularVisits']) || 0);
      }

    });

    const configuredKpis = calculateAggregatedTeamPerformance(prevAgents, teamConfig, { location, preferConfiguredWeights: isMergedTeam })?.kpis
      ?? aggregateConfiguredTeamKpis(prevAgents, teamConfig, { location, preferConfiguredWeights: isMergedTeam });
    const dynamicKpis = [...configuredKpis.values()];
    const bookingCR = isEgyptInbound
      ? inboundBookingPercent(totalBookings, totalInboundCalls)
      : configuredKpiPercent(configuredKpis, 'Booking Rate')
        ?? (totalCallsHandled > 0 ? (totalBookings / totalCallsHandled) * 100 : 0);
    const attendCR = configuredKpiPercent(configuredKpis, 'Attendance Rate')
      ?? (totalBookings > 0 ? (totalAttended / totalBookings) * 100 : 0);
    const configuredAhtMinutes = configuredKpiActual(configuredKpis, 'AHT (Handle Time)');
    const avgAHTSec = configuredAhtMinutes !== undefined
      ? configuredAhtMinutes * 60
      : prevAgents.length > 0 ? totalAHTSeconds / prevAgents.length : 0;
    const abandonRate = configuredKpiPercent(configuredKpis, 'Abandon Rate')
      ?? (totalCallsHandled > 0 ? (totalAbandoned / totalCallsHandled) * 100 : 0);
    const reachabilityRate = configuredKpiPercent(configuredKpis, 'Reachability')
      ?? (agentsWithReachability > 0 ? (totalReachability / agentsWithReachability) * 100 : 0);
    const utzRate = agentsWithUTZ > 0 ? (totalUTZ / agentsWithUTZ) * 100 : 0;

    const opCensusRate = configuredKpiPercent(configuredKpis, 'OP Census Ach') ?? (salesOPCensusTarget > 0 ? (salesOPCensusActual / salesOPCensusTarget) * 100 : (agentsWithOPCensus > 0 ? (totalOPCensus / agentsWithOPCensus) * 100 : 0));
    const opRevenueRate = configuredKpiPercent(configuredKpis, 'OP Revenue Ach') ?? (salesOPRevenueTarget > 0 ? (salesOPRevenueActual / salesOPRevenueTarget) * 100 : (agentsWithOPRevenue > 0 ? (totalOPRevenue / agentsWithOPRevenue) * 100 : 0));
    const ipCensusRate = configuredKpiPercent(configuredKpis, 'IP Census Ach') ?? (salesIPCensusTarget > 0 ? (salesIPCensusActual / salesIPCensusTarget) * 100 : (agentsWithIPCensus > 0 ? (totalIPCensus / agentsWithIPCensus) * 100 : 0));
    const ipRevenueRate = configuredKpiPercent(configuredKpis, 'IP Revenue Ach') ?? (salesIPRevenueTarget > 0 ? (salesIPRevenueActual / salesIPRevenueTarget) * 100 : (agentsWithIPRevenue > 0 ? (totalIPRevenue / agentsWithIPRevenue) * 100 : 0));
    const activityRate = configuredKpiPercent(configuredKpis, 'Activity Score') ?? (salesActivityTarget > 0 ? (salesActivityActual / salesActivityTarget) * 100 : (agentsWithActivity > 0 ? (totalActivity / agentsWithActivity) * 100 : 0));
    const totalCensusRate = salesTotalCensusTarget > 0 ? (salesTotalCensusActual / salesTotalCensusTarget) * 100 : (agentsWithTotalCensus > 0 ? (totalTotalCensus / agentsWithTotalCensus) * 100 : 0);
    const totalRevenueRate = salesTotalRevenueTarget > 0 ? (salesTotalRevenueActual / salesTotalRevenueTarget) * 100 : (agentsWithTotalRevenue > 0 ? (totalTotalRevenue / agentsWithTotalRevenue) * 100 : 0);
    const preApprovalsIpMetrics = teamId === 'pre-approvals'
      ? aggregatePreApprovalsIpMetrics(prevAgents)
      : null;
    const submissionRate = configuredKpiPercent(configuredKpis, 'Submission Rate')
      ?? preApprovalsIpMetrics?.submissionRate
      ?? (agentsWithSubmission > 0 ? (totalSubmission / agentsWithSubmission) * 100 : 0);
    const rejectionRate = configuredKpiPercent(configuredKpis, 'Rejection Rate')
      ?? preApprovalsIpMetrics?.rejectionRate
      ?? (agentsWithRejection > 0 ? (totalRejection / agentsWithRejection) * 100 : 0);
    const errorRate = configuredKpiPercent(configuredKpis, 'Initial Error Rate')
      ?? preApprovalsIpMetrics?.errorRate
      ?? (agentsWithError > 0 ? (totalError / agentsWithError) * 100 : 0);

    return {
      bookingCR,
      attendCR,
      avgAHTSec,
      abandonRate,
      reachabilityRate,
      utzRate,
      opCensusRate,
      opRevenueRate,
      ipCensusRate,
      ipRevenueRate,
      activityRate,
      totalCensusRate,
      totalRevenueRate,
      submissionRate,
      rejectionRate,
      errorRate,
      rejectionWeight: preApprovalsIpMetrics?.rejectionWeight,
      rejectionContribution: preApprovalsIpMetrics?.rejectionContribution,
      errorWeight: preApprovalsIpMetrics?.errorWeight,
      errorContribution: preApprovalsIpMetrics?.errorContribution,
      submissionWeight: preApprovalsIpMetrics?.submissionWeight,
      submissionContribution: preApprovalsIpMetrics?.submissionContribution,
      dynamicKpis,
    };
  }, [prevPeriodKey, previousPeriodAgents, matchesRouteTeam, location, teamId, teamConfig, isMergedTeam, isCallCenterParent, callCenterChannel, isEgyptInbound]);

  // Filter and compute Top 3 / Bottom 3 performers on the fly
  const rosterData = useMemo(() => {
    const teamAgents = rosterSource;
    const takeUniqueEmployees = (agents: TeamAgentRow[], limit: number) => {
      const selected: TeamAgentRow[] = [];
      const seenEmployeeIds = new Set<string>();

      for (const agent of agents) {
        if (seenEmployeeIds.has(agent.id)) continue;
        seenEmployeeIds.add(agent.id);
        selected.push(agent);
        if (selected.length === limit) break;
      }

      return selected;
    };

    // Sort to find Top 3 (Score descending)
    const sortedDesc = [...teamAgents].sort((a, b) => scoreForDisplay(b) - scoreForDisplay(a));
    const top3 = takeUniqueEmployees(sortedDesc, 3);
    const topEmployeeIds = new Set(top3.map((agent) => agent.id));

    // Bottom performers must be below target and must not already appear in Top 3.
    const belowTargetAgents = teamAgents.filter((agent) => scoreForDisplay(agent) < 80);
    const bottomCandidates = belowTargetAgents.filter((agent) => !topEmployeeIds.has(agent.id));
    const sortedAsc = [...bottomCandidates].sort((a, b) => scoreForDisplay(a) - scoreForDisplay(b));
    const bottom3 = takeUniqueEmployees(sortedAsc, 3);

    const allMeetStandards = belowTargetAgents.length === 0;

    return {
      top3,
      bottom3,
      allMeetStandards,
      teamAgents,
    };
  }, [rosterSource]);

  // Filter + sort for the full list view
  const filtered = useMemo(() => {
    const data = [...rosterSource];
    if (search) {
      const query = search.toLowerCase();
      return data.filter((r) => r.name.toLowerCase().includes(query));
    }
    data.sort((a, b) => {
      let cmp = 0;
      if (sortCol === 'score') cmp = scoreForDisplay(a) - scoreForDisplay(b);
      else if (sortCol === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortCol === 'status') cmp = a.status.localeCompare(b.status);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return data;
  }, [rosterSource, search, sortCol, sortDir]);

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const toggleSort = (col: 'score' | 'name' | 'status') => {
    if (sortCol === col) setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    else {
      setSortCol(col);
      setSortDir('desc');
    }
    setPage(1);
  };

  // Pie data
  const pieData = (['A', 'B', 'C', 'D', 'E'] as const)
    .map((g) => ({ name: `Class ${g}`, value: metrics.classCounts[g], color: GRADE_PIE_COLORS[g] }))
    .filter((d) => d.value > 0);

  // Trend line: avg score over months (team-filtered)
  const trendData = useMemo(() => {
    let filteredAgents = allAgents.filter((a) => matchesRouteTeam(a.identity.team));

    if (isCallCenterParent && callCenterChannel !== 'all') {
      filteredAgents = filteredAgents.filter((a) => isCallCenterChannelTeam(a.identity.team, callCenterChannel));
    }
    filteredAgents = filteredAgents.filter(matchesPresentationScope);

    if (location !== 'all') {
      filteredAgents = filteredAgents.filter((a) => agentMatchesLocation(a, location));
    }

    const useHeadline = teamId !== 'all';
    const previousHeadlineMonth = useHeadline
      ? previousTeamAgents.find((agent) => agent.identity.month)?.identity.month ?? null
      : null;

    return dashboardMonths.slice(-6).map((m) => {
      const monthAgents = filteredAgents.filter((a) => a.identity.month === m && hasRealActivity(a));
      const canonicalScore = getCanonicalTeamScore(monthAgents);
      const fallbackScore = monthAgents.length > 0
        ? monthAgents.reduce((sum, a) => sum + resolveDisplayScore(a, activeTeamWeights), 0) / monthAgents.length
        : 0;

      const computedScore = isCallCenterAggregate
        ? (getCallCenterThreeGroupSummary(monthAgents).overall ?? fallbackScore)
        : displayedTeamScore(
            canonicalScore,
            fallbackScore,
            recordsUseAppliedPin(monthAgents),
          );

      return {
        month: m.slice(0, 3),
        score: trendPointScore({
          month: m,
          activeMonth: activeMonthName,
          previousMonth: previousHeadlineMonth,
          useHeadline,
          headlineScore: calculatedAvgScore,
          previousScore: calculatedPrevAvgScore,
          computedScore,
        }),
      };
    });
  }, [dashboardMonths, allAgents, matchesRouteTeam, location, getCanonicalTeamScore, getCallCenterThreeGroupSummary, activeTeamWeights, isCallCenterParent, isCallCenterAggregate, callCenterChannel, matchesPresentationScope, teamId, previousTeamAgents, activeMonthName, calculatedAvgScore, calculatedPrevAvgScore]);

  const kpiTrends = useMemo(() => {
    if (teamId === 'all') return undefined;
    let scopedAgents = allAgents.filter((a) => matchesRouteTeam(a.identity.team));
    if (isCallCenterParent && callCenterChannel !== 'all') {
      scopedAgents = scopedAgents.filter((a) => isCallCenterChannelTeam(a.identity.team, callCenterChannel));
    }
    scopedAgents = scopedAgents.filter(matchesPresentationScope);
    if (location !== 'all') {
      scopedAgents = scopedAgents.filter((a) => agentMatchesLocation(a, location));
    }
    const effectiveTeamId = isRcmParent && workflowConfigTeam
      ? workflowConfigTeam.toLowerCase().replace(/[^a-z0-9]+/g, '-')
      : scoredTeamId;
    return buildTeamKpiSixMonthTrends({
      agents: scopedAgents,
      dashboardMonths,
      activeMonth: month === 'All' ? undefined : activeMonthName,
      teamConfig,
      location,
      teamId: effectiveTeamId,
      isMergedTeam,
      isEgyptInbound,
      isOutbound: effectiveTeamId?.toLowerCase() === 'outbound',
    });
  }, [
    teamId,
    allAgents,
    matchesRouteTeam,
    isCallCenterParent,
    callCenterChannel,
    matchesPresentationScope,
    location,
    isRcmParent,
    workflowConfigTeam,
    scoredTeamId,
    dashboardMonths,
    month,
    activeMonthName,
    teamConfig,
    isMergedTeam,
    isEgyptInbound,
  ]);

  const performanceBullets = useMemo(() => {
    const bullets: Array<{
      icon: LucideIcon;
      title: string;
      desc: string;
      badgeText?: string;
      status: 'success' | 'warning' | 'danger' | 'info';
    }> = [];

    if (presentationRows.length === 0) {
      bullets.push({
        icon: AlertCircle,
        title: 'No Performance Data',
        desc: 'No performance records are available for this team in the selected month.',
        badgeText: 'NO DATA',
        status: 'info'
      });
      return bullets;
    }

    const avg = calculatedAvgScore;
    const pinnedHeadline = recordsUseAppliedPin(presentationRows.map((row) => row.raw));

    // 1. Grade Distribution description (Always present if rows exist)
    let gradesDesc = 'mixed with standard performance distribution';
    let avgStatus: 'success' | 'warning' | 'danger' | 'info' = 'warning';
    let avgBadge = 'STABLE';
    let avgIcon = TrendingUp;;

    if (avg >= 85) {
      gradesDesc = 'strong with most agents meeting or exceeding expectations';
      avgStatus = 'success';
      avgBadge = 'EXCELLENT';
      avgIcon = Award;
    } else if (avg >= 75) {
      avgStatus = 'warning';
      avgBadge = 'STABLE';
      avgIcon = TrendingUp;
      if (scoredTeamId === 'outbound') {
        gradesDesc = 'mixed with structural blockers in lead quality';
      } else if (scoredTeamId === 'inbound') {
        gradesDesc = 'mixed with structural blockers in queue handling';
      } else if (teamId === 'pre-approvals') {
        gradesDesc = 'mixed with structural blockers in approval pipelines';
      } else if (teamId === 'sales') {
        gradesDesc = 'mixed with structural blockers in sales conversion';
      } else {
        gradesDesc = 'mixed with some structural blockers in performance';
      }
    } else if (avg > 0) {
      gradesDesc = 'low with multiple agents requiring close supervision';
      avgStatus = 'danger';
      avgBadge = 'NEEDS ATTENTION';
      avgIcon = AlertCircle;
    }

    bullets.push({
      icon: avgIcon,
      title: `Team Average Score: ${avg.toFixed(1)}%`,
      desc: pinnedHeadline && Math.abs(avg - hookAvgScore) > 15
        ? 'This is the pooled team score from applied KPI totals. Individual grades stay on the roster.'
        : `Overall team grades are ${gradesDesc}.`,
      badgeText: avgBadge,
      status: avgStatus
    });

    // Worst performing agent details
    const sortedRows = [...presentationRows].sort((a, b) => (a.displayWeightedScore ?? a.score) - (b.displayWeightedScore ?? b.score));
    const worstAgent = sortedRows.length > 0 && (sortedRows[0].displayWeightedScore ?? sortedRows[0].score) < 80 ? sortedRows[0] : null;
    const worstAgentName = worstAgent ? worstAgent.name.split(' ')[0] : '';

    // Check availability of each KPI in the filtered month's records (non-zero check)
    const hasBooking = presentationRows.some(r => r.raw.actual?.booking_rate !== undefined && r.raw.actual?.booking_rate > 0);
    const hasReachability = presentationRows.some(r => r.raw.actual?.reachability_rate !== undefined && r.raw.actual?.reachability_rate > 0);
    const hasAbandon = presentationRows.some(r => r.raw.actual?.abandon_rate !== undefined && r.raw.actual?.abandon_rate > 0);
    const hasUtz = presentationRows.some(r => r.raw.actual?.utz_rate !== undefined && r.raw.actual?.utz_rate > 0);
    const hasSubmission = presentationRows.some(r => r.raw.actual?.submission_rate !== undefined && r.raw.actual?.submission_rate > 0);
    const hasRejectionOrError = presentationRows.some(r =>
      (r.raw.actual?.rejection_rate !== undefined && r.raw.actual?.rejection_rate > 0) ||
      (r.raw.actual?.initial_error_rate !== undefined && r.raw.actual?.initial_error_rate > 0)
    );

    // 2. Core targets & 3. Reachability/Abandon Rate/worst performer
    if (scoredTeamId === 'outbound') {
      if (hasBooking) {
        const bTarget = 46;
        const bCR = teamMetrics.bookingCR;
        const meetsB = bCR >= bTarget;
        bullets.push({
          icon: Target,
          title: `Booking Conversion: ${bCR.toFixed(1)}%`,
          desc: `Target is ${bTarget}%. Performance is currently running ${meetsB ? 'above' : 'below'} standard.`,
          badgeText: meetsB ? 'TARGET MET' : bCR < bTarget * 0.7 ? 'CRITICAL' : 'BELOW TARGET',
          status: meetsB ? 'success' : bCR < bTarget * 0.7 ? 'danger' : 'warning'
        });
      }

      if (hasReachability) {
        const rCR = teamMetrics.reachabilityRate;
        const meetsR = rCR >= 75;
        if (worstAgent) {
          bullets.push({
            icon: Activity,
            title: `Reachability Rate: ${rCR.toFixed(1)}%`,
            desc: `Departmental target is 75%. Coaching is recommended for ${worstAgentName} (Attendance CR: ${(worstAgent.attendRate * 100).toFixed(1)}%) to improve outbound performance.`,
            badgeText: meetsR ? 'STABLE' : 'NEEDS FOCUS',
            status: meetsR ? 'success' : 'warning'
          });
        } else {
          bullets.push({
            icon: Activity,
            title: `Reachability Rate: ${rCR.toFixed(1)}%`,
            desc: `Departmental target is 75%. Reachability is performing stably and all agents meet standards.`,
            badgeText: 'TARGET MET',
            status: 'success'
          });
        }
      }
    } else if (scoredTeamId === 'inbound') {
      if (hasBooking) {
        const bTarget = 45;
        const bCR = teamMetrics.bookingCR;
        const meetsB = bCR >= bTarget;
        bullets.push({
          icon: Target,
          title: `Booking Conversion: ${bCR.toFixed(1)}%`,
          desc: `Target is ${bTarget}%. Performance is currently running ${meetsB ? 'above' : 'below'} standard.`,
          badgeText: meetsB ? 'TARGET MET' : bCR < bTarget * 0.7 ? 'CRITICAL' : 'BELOW TARGET',
          status: meetsB ? 'success' : bCR < bTarget * 0.7 ? 'danger' : 'warning'
        });
      }

      if (hasUtz) {
        const utzR = teamMetrics.utzRate;
        const meetsU = utzR >= 85;
        bullets.push({
          icon: Activity,
          title: `Utilization Rate: ${utzR.toFixed(1)}%`,
          desc: `Target is 85%. Current rate is running ${meetsU ? 'above' : 'below'} standard.`,
          badgeText: meetsU ? 'TARGET MET' : 'BELOW TARGET',
          status: meetsU ? 'success' : 'warning'
        });
      } else if (hasAbandon) {
        const abR = teamMetrics.abandonRate;
        const meetsA = abR <= 1.0;
        if (worstAgent) {
          bullets.push({
            icon: Activity,
            title: `Call Abandon Rate: ${abR.toFixed(1)}%`,
            desc: `Inbound threshold is 1.0%. Coaching is recommended for ${worstAgentName} (AHT: ${worstAgent.ahtMinutes.toFixed(1)} min) to reduce queue hold times.`,
            badgeText: meetsA ? 'STABLE' : 'HIGH ABANDON',
            status: meetsA ? 'success' : 'danger'
          });
        } else {
          bullets.push({
            icon: Activity,
            title: `Call Abandon Rate: ${abR.toFixed(1)}%`,
            desc: `Inbound threshold is 1.0%. Abandon rate is within target bounds.`,
            badgeText: 'TARGET MET',
            status: 'success'
          });
        }
      }
    } else if (teamId === 'pre-approvals') {
      if (hasSubmission) {
        const sTarget = 90;
        const sRate = teamMetrics.submissionRate || 0;
        const meetsS = sRate >= sTarget;
        bullets.push({
          icon: Target,
          title: `Submission Rate: ${sRate.toFixed(1)}%`,
          desc: `Pre-approvals target is ${sTarget}%. Current rate is running ${meetsS ? 'above' : 'below'} target.`,
          badgeText: meetsS ? 'TARGET MET' : sRate < sTarget * 0.7 ? 'CRITICAL' : 'BELOW TARGET',
          status: meetsS ? 'success' : sRate < sTarget * 0.7 ? 'danger' : 'warning'
        });
      }

      if (hasRejectionOrError) {
        const rejR = teamMetrics.rejectionRate || 0;
        const errR = teamMetrics.errorRate || 0;
        const meetsRE = rejR <= 3.0 && errR <= 3.0;
        if (worstAgent) {
          const rawActual = worstAgent.raw?.actual || {};
          const agentErrorRate = (rawActual.initial_error_rate ?? 0) * 100;
          bullets.push({
            icon: AlertTriangle,
            title: `Rejection (${rejR.toFixed(1)}%) & Error (${errR.toFixed(1)}%)`,
            desc: `Monitored threshold is 3.0%. Coaching recommended for ${worstAgentName} (Error Rate: ${agentErrorRate.toFixed(1)}%) to enhance accuracy.`,
            badgeText: meetsRE ? 'STABLE' : 'NEEDS ACTION',
            status: meetsRE ? 'success' : 'warning'
          });
        } else {
          bullets.push({
            icon: AlertTriangle,
            title: `Rejection (${rejR.toFixed(1)}%) & Error (${errR.toFixed(1)}%)`,
            desc: `Monitored threshold is 3.0%. Rejection and Error metrics are stable and on target.`,
            badgeText: 'TARGET MET',
            status: 'success'
          });
        }
      }
    } else if (teamMetrics.dynamicKpis && teamMetrics.dynamicKpis.length > 0) {
      teamMetrics.dynamicKpis.forEach((kpi) => {
        if (kpi.basisVaries || !Number.isFinite(kpi.target)) return;
        const isOnTarget = kpi.isLowerBetter ? kpi.actual <= kpi.target : kpi.actual >= kpi.target;
        const diffPct = kpi.target !== 0 ? Math.abs((kpi.actual - kpi.target) / kpi.target) * 100 : 0;
        
        let status: 'success' | 'warning' | 'danger' | 'info' = 'success';
        let badgeText = 'TARGET MET';
        
        if (!isOnTarget) {
          status = diffPct > 20 ? 'danger' : 'warning';
          badgeText = diffPct > 20 ? 'CRITICAL' : 'BELOW TARGET';
        }

        const formatVal = (val: number, unit: string) => {
          if (unit === '%') return `${(val * 100).toFixed(1)}%`;
          if (unit === 'currency') return `AED ${val.toFixed(1)}`;
          if (unit === 'min') return `${val.toFixed(1)} min`;
          return val.toFixed(1);
        };

        let bulletIcon = Activity;
        if (kpi.label.toLowerCase().includes('error')) bulletIcon = AlertTriangle;
        else if (kpi.label.toLowerCase().includes('rejection')) bulletIcon = AlertCircle;
        else if (isOnTarget) bulletIcon = Target;

        bullets.push({
          icon: bulletIcon,
          title: `${kpi.label}: ${formatVal(kpi.actual, kpi.unit ?? '')}`,
          desc: `Target is ${formatVal(kpi.target, kpi.unit ?? '')}. Team is currently ${isOnTarget ? 'meeting' : 'missing'} the target.`,
          badgeText,
          status
        });
      });
    } else {
      bullets.push({
        icon: Activity,
        title: 'Cross-Departmental Performance',
        desc: 'Metrics are aggregated across all active departments.',
        status: 'info'
      });
    }

    return bullets;
  }, [teamId, scoredTeamId, hookAvgScore, calculatedAvgScore, presentationRows, teamMetrics]);

  const teamPageContext = useMemo<PageContextV1>(() => {
    const effectiveTeamName =
      workflowConfigTeam ||
      teamName ||
      (displayName && displayName !== 'All Teams' ? displayName : null);
    const primaryDriverKpi =
      teamKpiAnalysis.find((kpi) => !kpi.targetMet)?.label ??
      teamKpiAnalysis[0]?.label ??
      null;
    const normalizedBranch =
      location === 'all'
        ? null
        : location === 'dubai'
          ? 'Dubai'
          : location === 'sharjah'
            ? 'Sharjah'
            : location === 'ajman'
              ? 'Ajman'
              : location === 'clinics'
                ? 'Clinics'
                : location;
    const normalizedRegion =
      region === 'All'
        ? null
        : region === 'EGY'
          ? 'Egypt'
          : region === 'UAE'
            ? 'UAE'
            : region;
    return {
      page_id: 'team_dashboard',
      route_id: `/team/${teamId ?? 'all'}`,
      region: normalizedRegion,
      branch: normalizedBranch,
      period: insightPeriodKey ?? null,
      month: activeMonthName || (month === 'All' ? null : month),
      year: insightYear ?? null,
      team_id: effectiveTeamName,
      performance_level: performanceLevel === 'All' ? null : performanceLevel,
      selected_metric_id: primaryDriverKpi,
      user_selected_metric: false,
      employee_id: modalEmployee?.id ?? null,
      is_fallback_data: String(dataSource) === 'sample' || String(dataSource) === 'fallback',
    };
  }, [
    activeMonthName,
    dataSource,
    displayName,
    insightPeriodKey,
    insightYear,
    location,
    modalEmployee?.id,
    month,
    performanceLevel,
    region,
    teamId,
    teamKpiAnalysis,
    teamName,
    workflowConfigTeam,
  ]);

  const allTeamsMonthOptions = availableTeamPeriods.length > 0
    ? [...availableTeamPeriods].reverse().flatMap(({ month: label, year }) => {
      const number = MONTH_NUMBER[label];
      return number ? [{ value: `${year}-${String(number).padStart(2, '0')}`, label: `${label} ${year}` }] : [];
    })
    : [...dashboardMonths].reverse().map((value) => ({ value, label: value }));
  if (monthSelector !== 'All' && !allTeamsMonthOptions.some(({ value }) => value === monthSelector)) {
    const selected = parseReportingSelector(monthSelector);
    const label = selected.kind === 'exact' ? `${selected.month} ${selected.year}` : monthSelector;
    allTeamsMonthOptions.unshift({ value: monthSelector, label });
  }

  const updateAllTeamsFilters = (update: (params: URLSearchParams) => void) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      update(next);
      return next;
    });
    setPage(1);
  };
  const allTeamsFilterDock = teamId === 'all' && !isTeamAccessRestricted && (
    <TeamFilterDock
      month={monthSelector}
      months={allTeamsMonthOptions}
      region={region}
      branch={location}
      onMonthChange={(value) => updateAllTeamsFilters((params) => {
        for (const key of ['month', 'period', 'year']) params.delete(key);
        if (value !== 'All') params.set(parseReportingSelector(value).kind === 'exact' ? 'period' : 'month', value);
      })}
      onRegionChange={(value) => updateAllTeamsFilters((params) => {
        if (value === 'All') params.delete('region');
        else params.set('region', value);
      })}
      onBranchChange={(value) => updateAllTeamsFilters((params) => {
        params.delete('location');
        if (value === 'all') params.delete('branch');
        else params.set('branch', value);
      })}
      onClear={() => updateAllTeamsFilters((params) => {
        for (const key of ['month', 'period', 'year', 'region', 'branch', 'location']) params.delete(key);
      })}
    />
  );

  if (loading) {
    return allTeamsFilterDock ? (
      <div className="app-page-shell rf-page rf-page--team-dashboard text-slate-800">
        {allTeamsFilterDock}
        <OperationalViewSkeleton />
      </div>
    ) : <OperationalViewSkeleton />;
  }

  // Export Excel
  const handleExport = async () => {
    const exportTeam = isRcmParent
      ? RCM_TEAM
      : isPreApprovalsParent
      ? preApprovalsWorkflow === 'op_final'
        ? MERGED_OP_FINAL_TEAM
        : preApprovalsWorkflow === 'ip_final'
          ? MERGED_IP_FINAL_TEAM
          : preApprovalsWorkflow === 'ip_elective'
            ? 'Pre-Approvals IP Elective Dubai'
            : PRE_APPROVALS_UAE_TEAM
      : isCallCenterParent
        ? callCenterChannel === 'inbound'
          ? 'Inbound'
          : callCenterChannel === 'outbound'
            ? 'Outbound'
            : CALL_CENTER_TEAM
      : scopedTeamName || 'All';
    const params = new URLSearchParams({
      month: month === 'All' ? 'All' : month,
      team: exportTeam,
      format: 'excel',
      performance_level: performanceLevel,
    });
    if (sharedCountry) params.set('region', sharedCountry);
    if (isPreApprovalsParent) params.set('workflow', preApprovalsWorkflow);
    if (isCallCenterParent) params.set('channel', callCenterChannel);
    if (isRcmParent) params.set('domain', rcmDomain);
    if (isRcmParent) params.set('group', rcmGroup);
    try {
      const res = await fetchWithRole(`${API_BASE}/api/performance/export?${params}`);
      if (!res.ok) {
        alert('Export failed. Check your role permissions.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `PMS_${[displayName, sharedCountry, month].filter(Boolean).join('_')}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      const message = teamExportFailureAlert(error);
      if (message) alert(message);
    }
  };

  if (functionScope.restricted && functionScope.loadError) {
    return <div className="app-page-shell rf-page rf-page--team-dashboard flex min-h-[40vh] items-center justify-center"><p role="alert">Unable to verify your function access. Refresh and try again.</p></div>;
  }
  if (functionScope.restricted && !functionScope.ready) {
    return <div className="app-page-shell rf-page rf-page--team-dashboard flex min-h-[40vh] items-center justify-center"><p role="status">Checking your function access…</p></div>;
  }

  // An id that is not a known team gets the not-found state, never an invented title or data.
  if (teamId !== 'all' && !resolvedTeamName) {
    return (
      <div className="app-page-shell rf-page rf-page--team-dashboard text-slate-800">
        <Breadcrumb items={[
          { label: 'Executive Summary', href: '/executive', icon: 'home' },
          { label: 'Team not found', icon: 'team' },
        ]} />
        <NoDataEmptyState
          emptyTitle="Team not found"
          emptyDescription={`No team matches “${teamId ?? ''}”. Open a team from the Executive Summary or the sidebar.`}
        />
      </div>
    );
  }

  if (!isTeamAccessRestricted && hasBalancedScorecard && teamName) {
    return (
      <Suspense fallback={<div className="app-page-shell rf-page rf-page--team-dashboard flex min-h-[40vh] items-center justify-center" role="status">Loading scorecard…</div>}>
        <BalancedScorecardWorkspace
          teamName={teamName}
          displayName={displayName}
          config={teamConfig}
        />
      </Suspense>
    );
  }

  if (isTeamAccessRestricted || hookTotalAgents === 0) {
    const branchLabels: Record<LocationKey, string> = {
      all: 'all branches',
      dubai: 'Dubai',
      sharjah: 'Sharjah',
      ajman: 'Ajman',
      clinics: 'Clinics',
    };
    const hasEmptyBranchSelection = isMergedTeam && !isCallCenterParent && !branchSelections.includes('all') && !isTeamAccessRestricted;
    const emptyBranchLabel = hasEmptyBranchSelection
      ? branchSelections.map((branch) => branchLabels[branch]).join(' and ')
      : '';
    return (
      <div className="app-page-shell rf-page rf-page--team-dashboard text-slate-800">
        {allTeamsFilterDock}
        <TeamHeader
          displayName={displayName}
          showFilters={teamId !== 'all'}
          month={month}
          lockedBranch={assigned.branchLocked ? assigned.branchLabel : undefined}
          lockedRegion={lockedRegionLabel}
          breadcrumbs={breadcrumbs}
          uniqueMonths={dashboardMonths}
          setMonth={(m) => {
            setMonth(m);
            setPage(1);
          }}
          region={region}
          setRegion={(r) => {
            setRegion(r);
            setPage(1);
          }}
          location={location}
          setLocation={(l) => {
            setLocation(l);
            setPage(1);
          }}
          branchSelections={branchSelections}
          setBranchSelections={(next) => {
            setBranchSelections(next);
            setPage(1);
          }}
          multiBranchFilter={isMergedTeam && !isCallCenterParent}
          showPreApprovalsWorkflowFilter={isPreApprovalsParent || (isRcmParent && rcmDomain === 'pre_approvals' && rcmGroup !== 'offshore_egy')}
          preApprovalsWorkflow={preApprovalsWorkflow}
          setPreApprovalsWorkflow={handlePreApprovalsWorkflowChange}
          showCallCenterChannelFilter={isCallCenterParent}
          callCenterChannel={callCenterChannel}
          setCallCenterChannel={handleCallCenterChannelChange}
          showRcmDomainFilter={isRcmParent && rcmGroup !== 'offshore_egy'}
          rcmDomain={rcmDomain}
          setRcmDomain={handleRcmDomainChange}
          showRcmGroupFilter={isRcmParent}
          rcmGroup={rcmGroup}
          setRcmGroup={handleRcmGroupChange}
          showRcmEgyptTeamFilter={isRcmParent && rcmGroup === 'offshore_egy'}
          rcmEgyptTeam={egyTeam || 'all'}
          setRcmEgyptTeam={handleEgyTeamChange}
          rcmEgyptTeamOptions={egyptTeamOptions}
          onBack={() => navigate('/executive')}
          showRegionFilter={teamId === 'all' || canSwitchCountry}
          allowAllRegions={!sharedCountry}
          performanceLevel={performanceLevel}
          setPerformanceLevel={(level) => {
            setPerformanceLevel(level);
            setPage(1);
          }}
          disabledPerformanceLevel={true}
        />
        <NoDataEmptyState
          availablePeriods={isTeamAccessRestricted ? [] : availableTeamPeriods}
          selectedMonth={month}
          dataSource={dataSource}
          errorMessage={isTeamAccessRestricted ? (functionScope.restricted ? `403: Not in your functions (${functionScope.allowed.join(', ') || 'none assigned'}).` : '403: Access Denied for this team.') : errorMessage}
          emptyTitle={hasEmptyBranchSelection ? 'No Performance Data for Selected Branch' : undefined}
          emptyDescription={hasEmptyBranchSelection
            ? `No KPI numbers are available for ${emptyBranchLabel} in the selected period. Try another branch or choose All Branches.`
            : undefined}
          onSelectPeriod={(m) => {
            setMonth(m);
            setPage(1);
          }}
        />
        {!isTeamAccessRestricted && (
          <ContextualAssistantPanel pageContext={teamPageContext} onActionSaved={refreshPerformanceData} />
        )}
      </div>
    );
  }

  const getTeamIcon = () => {
    if (teamId === 'pre-approvals') {
      return <Shield size={18} className="text-white" />;
    }
    if (teamId === 'sales') {
      return <Target size={18} className="text-white" />;
    }
    if (teamId === 'coding') {
      return <Code size={18} className="text-white" />;
    }
    if (teamId === 'csr') {
      return <Headphones size={18} className="text-white" />;
    }
    if (teamId === 'pharmacy') {
      return <Pill size={18} className="text-white" />;
    }
    if (teamId === 'submission') {
      return <Send size={18} className="text-white" />;
    }
    return <Phone size={18} className="text-white" />;
  };

  const prevMonthShort = shortMonthLabel(prevPeriodKey);
  const summaryCards = teamId === 'all' ? [
    {
      label: role === 'Manager' ? 'Assigned Teams' : 'All Teams',
      value: metrics.totalAgents.toString(),
      sub: role === 'Manager'
        ? `${metrics.uniqueTeamCount} assigned teams`
        : `Across ${metrics.uniqueTeamCount} teams`,
      note: headcountNote,
      icon: <Users size={17} />,
      accent: 'border-l-blue-500',
      trendDelta: prevPeriodKey && prevTotalAgents > 0 ? metrics.totalAgents - prevTotalAgents : undefined,
      trendUnit: '',
      lowerTrendIsBetter: false,
      showStableTrend: true,
    },
    {
      label: 'Avg Performance Score',
      value: `${metrics.avgScore.toFixed(1)}%`,
      sub: 'All teams combined',
      icon: <TrendingUp size={17} />,
      accent: 'border-l-indigo-500',
      trendDelta: prevPeriodKey && prevAvgScore !== 0 ? metrics.avgScore - prevAvgScore : undefined,
      trendUnit: '%',
      lowerTrendIsBetter: false,
      showStableTrend: false,
    },
    {
      label: `Class A & B (≥${GRADE_THRESHOLDS.B}%)`,
      value: `${metrics.pctAB.toFixed(1)}%`,
      sub: `${metrics.classCounts.A + metrics.classCounts.B} agents meeting expectations`,
      icon: <Award size={17} />,
      accent: 'border-l-emerald-500',
      trendDelta: prevPeriodKey && prevPctAB !== 0 ? metrics.pctAB - prevPctAB : undefined,
      trendUnit: '%',
      lowerTrendIsBetter: false,
      showStableTrend: false,
    },
    {
      label: `Class D & E (<${GRADE_THRESHOLDS.C}%)`,
      value: `${metrics.pctDE.toFixed(1)}%`,
      sub: `${metrics.classCounts.D + metrics.classCounts.E} agents need attention`,
      icon: <AlertTriangle size={17} />,
      accent: 'border-l-red-500',
      trendDelta: prevPeriodKey && prevPctDE !== 0 ? metrics.pctDE - prevPctDE : undefined,
      trendUnit: '%',
      lowerTrendIsBetter: true,
      showStableTrend: false,
    },
  ] : [];

  return (
    <div className="app-page-shell rf-page rf-page--team-dashboard text-slate-800">
      {allTeamsFilterDock}
      {/* Header */}
      {showBscFallbackMessage && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
          Balanced Scorecard is not configured for this context yet.
        </div>
      )}
      <TeamHeader
        displayName={displayName}
        showFilters={teamId !== 'all'}
        month={month}
        lockedBranch={assigned.branchLocked ? assigned.branchLabel : undefined}
        lockedRegion={lockedRegionLabel}
        breadcrumbs={breadcrumbs}
        uniqueMonths={dashboardMonths}
        setMonth={(m) => {
          setMonth(m);
          setPage(1);
        }}
        region={region}
        setRegion={(r) => {
          setRegion(r);
          setPage(1);
        }}
        location={location}
        setLocation={(l) => {
          setLocation(l);
          setPage(1);
        }}
        branchSelections={branchSelections}
        setBranchSelections={(next) => {
          setBranchSelections(next);
          setPage(1);
        }}
        multiBranchFilter={isMergedTeam && !isCallCenterParent}
        showPreApprovalsWorkflowFilter={isPreApprovalsParent || (isRcmParent && rcmDomain === 'pre_approvals' && rcmGroup !== 'offshore_egy')}
        preApprovalsWorkflow={preApprovalsWorkflow}
        setPreApprovalsWorkflow={handlePreApprovalsWorkflowChange}
        showCallCenterChannelFilter={isCallCenterParent}
        callCenterChannel={callCenterChannel}
        setCallCenterChannel={handleCallCenterChannelChange}
        showRcmDomainFilter={isRcmParent && rcmGroup !== 'offshore_egy'}
        rcmDomain={rcmDomain}
        setRcmDomain={handleRcmDomainChange}
        showRcmGroupFilter={isRcmParent}
        rcmGroup={rcmGroup}
        setRcmGroup={handleRcmGroupChange}
        showRcmEgyptTeamFilter={isRcmParent && rcmGroup === 'offshore_egy'}
        rcmEgyptTeam={egyTeam || 'all'}
        setRcmEgyptTeam={handleEgyTeamChange}
        rcmEgyptTeamOptions={egyptTeamOptions}
        onBack={() => navigate('/executive')}
        showRegionFilter={teamId === 'all' || canSwitchCountry}
        allowAllRegions={!sharedCountry}
        performanceLevel={performanceLevel}
        setPerformanceLevel={(level) => {
          setPerformanceLevel(level);
          setPage(1);
        }}
        disabledPerformanceLevel={true}
      />

      {teamId === 'all' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {summaryCards.map((card) => (
            <KpiCard
              key={card.label}
              icon={card.icon}
              label={card.label}
              value={card.value}
              sub={card.sub}
              note={card.note}
              trendDelta={card.trendDelta}
              trendText={card.trendDelta === undefined ? undefined : formatMonthChange(card.trendDelta, card.trendUnit, prevMonthShort ?? '')}
              trendEmptyText={card.trendDelta === undefined ? missingMonthChangeText(Boolean(prevPeriodKey)) : undefined}
              lowerTrendIsBetter={card.lowerTrendIsBetter}
              showStableTrend={card.showStableTrend}
              accent={card.accent}
            />
          ))}
        </div>
      )}

      {/* KPI Cards section */}
      {teamId !== 'all' && (
        isRcmParent && rcmGroup === 'all' && rcmDomain === 'all' ? (
          <>
            <RcmGroupSummary rows={presentationRows} onGroupSelect={handleRcmGroupChange} />
            <DepartmentPositionKpis view={rcmPositionView} teamId="rcm" teamName={RCM_TEAM} month={month} />
          </>
        ) : isRcmParent && rcmGroup === 'offshore_egy' && !egyTeam ? (
          <RcmEgyptTeamSummary rows={presentationRows} onTeamSelect={handleEgyTeamChange} allAgents={allAgents} />
        ) : isRcmParent && rcmDomain === 'all' && rcmGroup !== 'offshore_egy' ? (
          <>
            <RcmDomainSummary rows={presentationRows} onDomainSelect={handleRcmDomainChange} allAgents={allAgents} />
            <DepartmentPositionKpis view={rcmPositionView} teamId="rcm" teamName={RCM_TEAM} month={month} />
          </>
        ) : isRcmParent && rcmDomain === 'pre_approvals' && preApprovalsWorkflow === 'all' && rcmGroup !== 'offshore_egy' ? (
          <PreApprovalsWorkflowSummary rows={presentationRows} onWorkflowSelect={handlePreApprovalsWorkflowChange} />
        ) : isPreApprovalsParent && preApprovalsWorkflow === 'all' ? (
          <PreApprovalsWorkflowSummary rows={presentationRows} onWorkflowSelect={handlePreApprovalsWorkflowChange} />
        ) : isCallCenterParent && callCenterChannel === 'all' ? (
          <>
            <CallCenterChannelSummary
              rows={presentationRows}
              onChannelSelect={handleCallCenterChannelChange}
              channelKpiAnalysis={callCenterChannelKpiAnalysis}
              channelScores={callCenterChannelScores}
            />
            <DepartmentPositionKpis view={callCenterPositionView} teamId="call-center" teamName={CALL_CENTER_TEAM} month={month} />
          </>
        ) : (
          <TeamKpiSection
            totalAgents={metrics.totalAgents}
            avgScore={metrics.avgScore}
            pctAB={metrics.pctAB}
            pctDE={metrics.pctDE}
            classCounts={metrics.classCounts}
            isCallCenterView={isCallCenterView}
            isInbound={isInbound}
            teamMetrics={teamMetrics}
            prevTeamMetrics={prevTeamMetrics}
            avgAHTSec={teamMetrics.avgAHTSec}
            teamId={isRcmParent && workflowConfigTeam ? workflowConfigTeam.toLowerCase().replace(/[^a-z0-9]+/g, '-') : scoredTeamId}
            teamWeights={activeTeamWeights}
            headcountNote={headcountNote}
            prevAvgScore={calculatedPrevAvgScore}
            prevPctAB={prevPctAB}
            prevPctDE={prevPctDE}
            prevMonthLabel={prevMonthShort}
            month={month}
            teamName={(isRcmParent && workflowConfigTeam ? workflowConfigTeam : teamName) ?? undefined}
            kpiTrends={kpiTrends}
          />
        )
      )}

      <Suspense
        fallback={
          <div
            className="grid grid-cols-1 gap-4 xl:grid-cols-2"
            aria-label="Loading performance charts"
          >
            <div className="h-[234px] animate-pulse rounded-xl bg-[var(--bg-sunken)]" />
            <div className="h-[234px] animate-pulse rounded-xl bg-[var(--bg-sunken)]" />
          </div>
        }
      >
        <TeamChartsSection pieData={pieData} trendData={trendData} />
      </Suspense>

      {/* Main Table / Roster Panel */}
      {(!isCallCenterAggregate || callCenterPositionRows.length > 0) && <TeamRosterSection
        showTopBottomToggle={teamId !== 'all'}
        showTeamColumn={teamId === 'all' || isPreApprovalsParent || isCallCenterParent || isRcmParent || isMergedTeam}
        rosterView={rosterView}
        setRosterView={setRosterView}
        search={search}
        setSearch={(s) => {
          setSearch(s);
          setPage(1);
        }}
        page={page}
        setPage={setPage}
        totalPages={totalPages}
        paginated={paginated}
        filtered={filtered}
        rosterData={rosterData}
        role={role || 'Viewer'}
        month={month}
        performanceLevel={performanceLevel}
        prevRows={prevRows}
        teamAverage={metrics.avgScore}
        getActionsForEmployee={getActionsForEmployee}
        onAddAction={(row) => setModalEmployee(row)}
        onEmployeeChanged={refreshPerformanceData}
        sortCol={sortCol}
        sortDir={sortDir}
        toggleSort={toggleSort}
        canExport={canExport}
        onExport={handleExport}
      />}

      {/* Team Performance Summary & Action Needed Cards */}
      {teamId !== 'all' && !isCallCenterAggregate && (
        <div className={`mt-6 grid w-full grid-cols-1 gap-4 ${teamKpiAnalysis.length > 0 ? 'xl:grid-cols-1' : 'xl:grid-cols-2'}`}>
          {/* Card 1: Performance Summary */}
          {teamKpiAnalysis.length === 0 && <div className="overflow-hidden rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] shadow-[0_12px_32px_rgba(15,23,42,0.06)]">
            <div className="flex h-full flex-col">
              {/* Header Banner */}
              <div className="team-summary-header flex items-center justify-between border-b border-[var(--border-light)] px-4 py-3">
                <h3 className="flex items-center gap-2 text-base font-extrabold tracking-wide text-[var(--team-summary-header-text)]">
                  {getTeamIcon()}
                  {scoredTeamId === 'outbound' ? 'Call Center – Outbound' :
                    scoredTeamId === 'inbound' ? 'Call Center – Inbound' :
                      displayName} – Performance Summary
                </h3>
              </div>

              {/* Body Content */}
              <div className="flex-1 space-y-3 p-4">
                <ul className="m-0 list-none space-y-3 pl-0">
                  {performanceBullets.map((bullet, idx) => {
                    const getIconConfig = (status: string) => {
                      switch (status) {
                        case 'success':
                          return {
                            bg: 'from-emerald-500 to-teal-500',
                            glow: 'shadow-[0_0_15px_rgba(16,185,129,0.35)]',
                            badge: 'bg-[var(--grade-a-bg)] text-[var(--grade-a-text)] border border-[var(--grade-a-border)]',
                            iconColor: 'text-white'
                          };
                        case 'warning':
                          return {
                            bg: 'from-amber-500 to-orange-500',
                            glow: 'shadow-[0_0_15px_rgba(245,158,11,0.35)]',
                            badge: 'bg-[var(--grade-c-bg)] text-[var(--grade-c-text)] border border-[var(--grade-c-border)]',
                            iconColor: 'text-white'
                          };
                        case 'danger':
                          return {
                            bg: 'from-rose-500 to-pink-500',
                            glow: 'shadow-[0_0_15px_rgba(244,63,94,0.35)]',
                            badge: 'bg-[var(--grade-e-bg)] text-[var(--grade-e-text)] border border-[var(--grade-e-border)]',
                            iconColor: 'text-white'
                          };
                        default:
                          return {
                            bg: 'from-blue-500 to-indigo-500',
                            glow: 'shadow-[0_0_15px_rgba(59,130,246,0.35)]',
                            badge: 'bg-[var(--grade-b-bg)] text-[var(--grade-b-text)] border border-[var(--grade-b-border)]',
                            iconColor: 'text-white'
                          };
                      }
                    };

                    const config = getIconConfig(bullet.status);
                    const BulletIcon = bullet.icon;

                    return (
                      <li
                        key={idx}
                        className="flex items-start gap-3.5 rounded-xl border border-[var(--border-light)] bg-[var(--bg-sunken)]/45 p-4 transition-colors hover:border-blue-200 hover:bg-blue-50/40"
                      >
                        <div className={`p-2.5 rounded-xl shrink-0 mt-0.5 bg-gradient-to-br ${config.bg} ${config.glow} ${config.iconColor}`}>
                          <BulletIcon size={18} />
                        </div>
                        <div className="flex-1 space-y-1">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="text-sm font-bold text-[var(--text-primary)]">{bullet.title}</span>
                            {bullet.badgeText && (
                              <span className={`text-xs font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md ${config.badge}`}>
                                {bullet.badgeText}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-medium leading-relaxed text-[var(--text-secondary)]">{bullet.desc}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <TeamPerformanceAnalysis
                  insights={teamPerformanceInsights}
                  loading={teamInsightsQuery.isLoading && canViewTeamInsights}
                />
              </div>
            </div>
          </div>}

          {/* Card 2: Key Actions & Corrective Action Summary */}
          <div className="overflow-hidden rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] shadow-[0_12px_32px_rgba(15,23,42,0.06)]">
            <div className="flex h-full flex-col">
              {/* Header Banner */}
              <div className="team-summary-header flex items-center justify-between border-b border-[var(--border-light)] px-4 py-3">
                <h3 className="flex items-center gap-2 text-base font-extrabold tracking-wide text-[var(--team-summary-header-text)]">
                  <Lightbulb size={18} />
                  {scoredTeamId === 'outbound' ? 'Call Center – Outbound' :
                    scoredTeamId === 'inbound' ? 'Call Center – Inbound' :
                      displayName} – Development & Actions
                </h3>
                {canAccessBroadAppPages(role) && !isEditingAction && (
                  <button
                    onClick={() => setIsEditingAction(true)}
                    className="team-summary-edit-button flex cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-bold shadow-sm transition-all hover:shadow-md"
                  >
                    <Edit2 size={13} />
                    Edit Key Action
                  </button>
                )}
              </div>

              {/* Body Content */}
              <div className="flex flex-1 flex-col justify-between space-y-4 p-4">
                <div className="space-y-4">
                  {/* Key Action bullet */}
                  <div className="flex items-start gap-4.5 rounded-xl border border-amber-500/20 bg-gradient-to-br from-amber-500/[0.08] to-orange-500/[0.08] p-4 shadow-[0_0_30px_rgba(245,158,11,0.05)] transition-all duration-300">
                    <div className="p-2.5 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 shadow-[0_0_15px_rgba(245,158,11,0.4)] text-white shrink-0 mt-0.5">
                      <Lightbulb size={18} className="animate-pulse" />
                    </div>
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2.5">
                        <span className="text-sm font-bold uppercase tracking-wide text-amber-700">
                          Key Action Required
                        </span>
                        {!isEditingAction && (
                          <span className="animate-pulse rounded-md border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-xs font-extrabold uppercase tracking-wider text-amber-700">
                            HIGH PRIOR
                          </span>
                        )}
                      </div>
                      <div className="text-xs leading-relaxed text-[var(--text-secondary)]">
                        {isEditingAction ? (
                          <div className="space-y-3.5 mt-2">
                            {teamActionSaveError && (
                              <div
                                role="alert"
                                aria-live="assertive"
                                className="flex items-start gap-3 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-3 text-rose-900"
                              >
                                <AlertCircle size={17} className="mt-0.5 shrink-0 text-rose-600" />
                                <div className="min-w-0 flex-1 space-y-1">
                                  <p className="text-xs font-extrabold">Couldn’t save this key action</p>
                                  <p className="text-xs leading-relaxed text-rose-800">
                                    {teamActionSaveError.message}
                                  </p>
                                  {teamActionSaveError.requestId && (
                                    <p className="pt-1 text-xs font-semibold">
                                      Reference:{' '}
                                      <code className="select-all rounded bg-white/70 px-1.5 py-0.5 font-mono text-xs">
                                        {teamActionSaveError.requestId}
                                      </code>
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setTeamActionSaveError(null)}
                                  aria-label="Dismiss save error"
                                  className="rounded-md p-1 text-rose-700 transition hover:bg-rose-100"
                                >
                                  <X size={15} />
                                </button>
                              </div>
                            )}
                            <textarea
                              value={actionInput}
                              onChange={(e) => {
                                setActionInput(e.target.value);
                                setTeamActionSaveError(null);
                              }}
                              placeholder="Specify the key action needed for this team..."
                              rows={3}
                              className="w-full rounded-xl border border-amber-500/30 bg-[var(--bg-surface)] px-4 py-3 text-xs font-semibold text-[var(--text-primary)] transition-all placeholder:text-[var(--text-faint)] focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-500/20"
                            />
                            <div className="flex justify-end gap-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setIsEditingAction(false);
                                  setActionInput(teamAction);
                                  setTeamActionSaveError(null);
                                }}
                                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-light)] bg-[var(--bg-sunken)] px-3.5 py-1.5 text-xs font-bold text-[var(--text-secondary)] transition-all hover:bg-[var(--bg-surface)]"
                              >
                                <X size={13} />
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={handleSaveTeamAction}
                                disabled={savingAction}
                                className="px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white text-xs font-extrabold rounded-lg border border-amber-500/20 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-md shadow-amber-500/10"
                              >
                                <Check size={13} />
                                {savingAction ? 'Saving...' : 'Save'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="mt-1 font-semibold italic leading-relaxed text-[var(--text-secondary)]">
                            "{teamAction || 'Under review by administration. Admin can click edit to add key action.'}"
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Summary of Corrective Actions */}
                  <div className="space-y-3 border-t border-[var(--border-light)] pt-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      Corrective Actions Summary for Agents ({teamActionsThisMonth.length})
                    </h4>
                    {teamActionsThisMonth.length === 0 ? (
                      <p className="text-xs italic text-[var(--text-muted)]">No corrective actions logged for this team's agents this month.</p>
                    ) : (
                      <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1.5 custom-scrollbar">
                        {teamActionsThisMonth.map((act) => {
                          const ActIcon = getActionTypeIcon(act.action_type);
                          const actColor = getActionTypeColor(act.action_type);
                          return (
                            <div
                              key={act.id}
                              className="flex items-start gap-3 rounded-lg border border-transparent bg-[var(--bg-sunken)]/40 p-3 text-xs transition-colors hover:border-blue-100 hover:bg-blue-50/50"
                            >
                              <div className={`p-1.5 rounded-lg bg-gradient-to-br ${actColor} shrink-0 mt-0.5 shadow-xs`}>
                                <ActIcon size={12} />
                              </div>
                              <div className="flex-1 min-w-0 space-y-0.5">
                                <div className="flex items-center justify-between gap-2">
                                  <Link
                                    to={`/employee/${act.employee_id}?month=${encodeURIComponent(month)}&performance_level=${encodeURIComponent(performanceLevel)}`}
                                    className="truncate font-bold text-blue-600 hover:underline"
                                  >
                                    {act.employee_name}
                                  </Link>
                                  <span className="text-xs font-bold uppercase text-[var(--text-muted)]">
                                    {act.action_type}
                                  </span>
                                </div>
                                <p
                                  className="truncate font-semibold text-[var(--text-primary)]"
                                  onMouseEnter={(e) => {
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    setHoverTooltip({
                                      text: act.action_text,
                                      x: rect.left + rect.width / 2,
                                      y: rect.top - 8
                                    });
                                  }}
                                  onMouseLeave={() => setHoverTooltip(null)}
                                >
                                  {act.action_text}
                                </p>
                                {act.root_cause_note && (
                                  <p className="text-xs italic leading-relaxed text-[var(--text-muted)]">
                                    "{act.root_cause_note}"
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {teamId !== 'all' && teamKpiAnalysis.length > 0 && (
        <TeamPerformanceIntelligence
          displayName={displayName}
          month={activeMonth}
          averageScore={metrics.avgScore}
          atRiskEmployees={metrics.classCounts.D + metrics.classCounts.E}
          kpis={teamKpiAnalysis}
        />
      )}

      {/* Action Modal */}
      {modalEmployee && (
        <EmployeeActionModal
          employee={modalEmployee}
          month={month === 'All' ? dashboardMonths[dashboardMonths.length - 1] || 'January' : month}
          teamWeights={weightsList.find((w) => matchesTeamConfig({ team: String(w.team || w.db_name || w.name || ''), weights: w.weights }, String(modalEmployee.team || '')))?.weights}
          onClose={() => setModalEmployee(null)}
        />
      )}

      {hoverTooltip && (
        <div
          className="fixed z-[9999] px-4 py-3 text-xs font-semibold text-white bg-slate-900/95 border border-slate-700/50 rounded-xl shadow-xl backdrop-blur-sm pointer-events-none -translate-x-1/2 -translate-y-full transition-all duration-200 animate-in fade-in zoom-in-95 max-w-[320px] break-words text-left"
          style={{
            left: hoverTooltip.x,
            top: hoverTooltip.y,
          }}
        >
          {(() => {
            const separators = ['▸', '•', '>', '»'];
            const activeSeparator = separators.find(s => hoverTooltip.text.includes(s));
            if (activeSeparator) {
              const items = hoverTooltip.text
                .split(activeSeparator)
                .map(item => item.trim())
                .filter(item => item.length > 0);
              return (
                <ul className="space-y-1.5 list-disc pl-4 text-slate-100">
                  {items.map((item, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {item}
                    </li>
                  ))}
                </ul>
              );
            }
            return <p className="leading-relaxed text-slate-100 text-center">{hoverTooltip.text}</p>;
          })()}
          <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-0.5 border-4 border-transparent border-t-slate-900/95" />
        </div>
      )}
      <ContextualAssistantPanel pageContext={teamPageContext} onActionSaved={refreshPerformanceData} />
    </div>
  );
};

export default TeamDashboardView;
