import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Image,
  BackHandler,
  Alert,
  Modal,
  Linking,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useTranslation } from "react-i18next";
import { INTL_LOCALES, SupportedLanguage } from "../src/i18n";
import { useTheme } from "../src/contexts/ThemeContext";
import { STATUS_COLORS } from "../src/theme";
import { useResponsive } from "../src/hooks/useResponsive";
import { useAuth } from "../src/contexts/AuthContext";
import { useClub } from "../src/contexts/ClubContext";
import { useSignedUrl } from "../hooks/useSignedUrl";
import { ServiceFactory } from "../services/ServiceFactory";
import { sendLogsToSentry, logInfo, logError, logWarn } from "../utils/logger";
import { Match, MatchStatus } from "../src/models/types";
import { Team, TeamStatus } from "../models/Team";
import { supabase } from "../src/config/supabase";
import JerseyIconSimple from "../components/icons/JerseySimpleIcon";
import { SOCIAL_LINKS } from "../constants/socialLinks";
import { BannerAdView } from "../components/ads/BannerAdView";

/**
 * ClubLogoImage - Helper component to display club logo with signed URL
 * Handles signed URL generation for private bucket access
 */
interface ClubLogoImageProps {
  logoUrl?: string | null;
  style: any;
  placeholderStyle: any;
  iconColor: string;
  placeholderBgColor: string;
}

function ClubLogoImage({ logoUrl, style, placeholderStyle, iconColor, placeholderBgColor }: ClubLogoImageProps) {
  const signedUrl = useSignedUrl(logoUrl);

  if (signedUrl) {
    return <Image source={{ uri: signedUrl }} style={style} />;
  }

  return (
    <View style={[placeholderStyle, { backgroundColor: placeholderBgColor }]}>
      <MaterialCommunityIcons name="shield-outline" size={24} color={iconColor} />
    </View>
  );
}
import DashboardStatsCards from "../components/dashboard/DashboardStatsCards";
import DashboardResumeMatchModal from "../components/dashboard/DashboardResumeMatchModal";
import DashboardTeamSwitcherModal from "../components/dashboard/DashboardTeamSwitcherModal";
import DashboardRecentMatches from "../components/dashboard/DashboardRecentMatches";
import GuestWelcomeModal from "../components/GuestWelcomeModal";
import MatchLimitModal from "../components/MatchLimitModal";
import LanguageSelector from "../components/LanguageSelector";
import { ROUTES } from "../constants/routes";
import { GUEST_IDS } from "../constants/matchConstants";
import { ANALYTICS_EVENTS, ANALYTICS_MATCH_ABANDON_REASON } from "../constants/analyticsEvents";
import { usePostHog } from "posthog-react-native";
import { COACH_ASSISTANT_LOGO_MARGIN } from "../src/utils/logoHelper";
import { SUBSCRIPTION_LIMITS, NOT_CONNECTED_LIMITS, SUBSCRIPTION_TIER } from "../models/Subscription";
import { AdminService } from "../services/AdminService";
import { showErrorAlert } from "../utils/errorAlert";

/**
 * DashboardScreen navigation prop type
 * Uses generic navigation type until we define full navigation params
 */
interface DashboardScreenProps {
  navigation: {
    navigate: (route: string, params?: any) => void;
    goBack: () => void;
    replace: (route: string, params?: any) => void;
  };
}

/**
 * DashboardScreen - Main dashboard view displaying:
 * - User greeting and header with theme toggle, logout, and club logo
 * - CTA card for club/team setup (if not configured)
 * - Team selector (for users with multiple teams)
 * - Quick stats (total matches, wins/losses ratio)
 * - "New Match" button
 * - Recent matches list (last 3 completed matches)
 *
 * Features:
 * - Displays matches from both local SQLite and Supabase (for authenticated users)
 * - Detects and prompts to resume unfinished matches
 * - Supports guest mode with local-only data
 * - Auto-reloads on screen focus and user changes
 */
export default function DashboardScreen({ navigation }: DashboardScreenProps) {
  const { t, i18n } = useTranslation();
  const { colors, isDark, setThemeMode } = useTheme();
  const { isCompact, sp, font } = useResponsive();
  const insets = useSafeAreaInsets();
  const { user, signOut, deleteAccount } = useAuth();
  const posthog = usePostHog();
  const { currentClub, allClubs, setCurrentClub: setGlobalCurrentClub, activeTeamId, setActiveTeamId } = useClub();
  const activeTeamIdRef = useRef(activeTeamId);
  useEffect(() => { activeTeamIdRef.current = activeTeamId; }, [activeTeamId]);

  const [loading, setLoading] = useState(true);
  const [teams, setTeams] = useState<Team[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [liveMatchToResume, setLiveMatchToResume] = useState<Match | null>(
    null
  );
  const [isNewMatchFlow, setIsNewMatchFlow] = useState(false); // true if opened from "Nouveau match" button
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showGuestWelcome, setShowGuestWelcome] = useState(false);
  const [showClubSwitcher, setShowClubSwitcher] = useState(false);
  const [showSocialLinks, setShowSocialLinks] = useState(false);
  const [showTeamSwitcher, setShowTeamSwitcher] = useState(false);
  const [showMatchLimitModal, setShowMatchLimitModal] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [guestMaxLocalMatches, setGuestMaxLocalMatches] = useState(NOT_CONNECTED_LIMITS.maxLocalMatches);

  const isGuest = !user;
  const userName =
    user?.user_metadata?.full_name || user?.email?.split("@")[0] || t("common.guest");

  // Generate signed URL for club logo (2h expiration)
  const clubLogoUrl = useSignedUrl(currentClub?.logoUrl);

  // Check admin status on mount and user change
  useEffect(() => {
    const checkAdminStatus = async () => {
      if (user) {
        const adminService = AdminService.getInstance();
        const admin = await adminService.isAdmin();
        setIsAdmin(admin);
      } else {
        setIsAdmin(false);
      }
    };
    checkAdminStatus();
  }, [user]);

  // Fetch guest match limit from DB (free tier)
  useEffect(() => {
    if (!isGuest) return;
    const fetchGuestLimit = async () => {
      try {
        const subscriptionService = ServiceFactory.getSubscriptionService(supabase);
        const limits = await subscriptionService.getLimitsForTier(SUBSCRIPTION_TIER.FREE);
        logInfo('DashboardScreen', '📦 Guest limits fetched from DB', { maxLocalMatches: limits.maxLocalMatches });
        setGuestMaxLocalMatches(limits.maxLocalMatches);
      } catch (error) {
        logWarn('DashboardScreen', '⚠️ Failed to fetch guest limits from DB, using fallback', { error });
      }
    };
    fetchGuestLimit();
  }, [isGuest]);

    // Block hardware back button to prevent going back to auth screen
  useEffect(() => {
    const backHandler = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        // Return true to prevent default behavior (going back)
        return true;
      }
    );

    return () => backHandler.remove();
  }, []);

  /**
   * Check if guest welcome modal should be shown
   * Checks on every focus if we need to show the welcome modal
   * IMPORTANT: Only show if there's NO active match to avoid modal conflicts
   */
  useFocusEffect(
    useCallback(() => {
      const checkGuestWelcome = async () => {
        logInfo("DashboardScreen", "🔍 Checking guest welcome on focus", { isGuest });

        if (isGuest) {
          const SHOW_ONCE_KEY = '@show_guest_welcome_once';
          const shouldShowValue = await AsyncStorage.getItem(SHOW_ONCE_KEY);
          const shouldShow = shouldShowValue !== null;

          logInfo("DashboardScreen", "📱 Guest welcome check", {
            shouldShow,
            willShow: shouldShow
          });

          if (shouldShow) {
            // Check if there's an active match - if yes, don't show guest welcome
            const matchListService = ServiceFactory.getMatchListService(supabase);
            const activeMatch = await matchListService.findActiveMatch(GUEST_IDS.CLUB);

            if (activeMatch) {
              logInfo("DashboardScreen", "⏭️ Skipping guest welcome - active match found");
              // Clear the flag anyway so it won't show later
              await AsyncStorage.removeItem(SHOW_ONCE_KEY);
            } else {
              logInfo("DashboardScreen", "✅ Showing guest welcome modal", {
                guestMaxLocalMatches_fromDB: guestMaxLocalMatches,
                source: "hardcoded static object — DB NOT fetched for guest",
              });
              setShowGuestWelcome(true);
              // Clear the flag so it won't show again on next focus
              await AsyncStorage.removeItem(SHOW_ONCE_KEY);
            }
          }
        }
      };

      checkGuestWelcome();
    }, [isGuest])
  );

  /**
   * Reload dashboard data when:
   * - Screen comes into focus (navigation)
   * - User changes (login/logout/switch account)
   * - Current club changes
   *
   * Using useFocusEffect instead of useEffect to avoid double loading
   * when both screen focus and user ID change simultaneously
   */
  useFocusEffect(
    useCallback(() => {
      logInfo("DashboardScreen", "🔄 Screen focused or club changed", {
        userId: user?.id,
        isGuest,
        clubId: currentClub?.id,
        clubName: currentClub?.name,
        clubLogoUrl: currentClub?.logoUrl,
        activeTeamId,
      });

      // Reset local state (but NOT activeTeamId from context)
      setTeams([]);
      setMatches([]);

      // Load fresh data only if we have a club (for authenticated users) or are in guest mode
      if (isGuest || currentClub) {
        loadDashboardData();
      } else {
        // Still loading club context, wait for it
        setLoading(false);
      }
    }, [user?.id, isGuest, currentClub?.id])
  );

  // Reload matches when team changes
  useEffect(() => {
    const reloadTeamData = async () => {
      if (activeTeamId && user && currentClub) {
        const matchListService = ServiceFactory.getMatchListService(supabase);

        // Reload matches for the selected team
        logInfo("DashboardScreen", "🔄 Reloading matches for team change", {
          teamId: activeTeamId,
        });
        const allMatches = await matchListService.loadAllMatches(
          user.id,
          currentClub.id,
          activeTeamId
        );
        setMatches(allMatches);
        logInfo("DashboardScreen", "✅ Matches reloaded", {
          totalCount: allMatches.length,
        });
      }
    };
    reloadTeamData();
  }, [activeTeamId]);

  /**
   * Loads all dashboard data including:
   * - Active/unfinished matches
   * - Local matches from SQLite (non-synced)
   * - Server matches from Supabase (for authenticated users)
   * - User's teams for current club
   *
   * Merges local and server data for comprehensive view
   * @param skipActiveMatchCheck - If true, skip checking for active matches (used after abandoning)
   */
  const loadDashboardData = async (skipActiveMatchCheck: boolean = false) => {
    try {
      setLoading(true);
      logInfo("DashboardScreen", "📊 Loading dashboard data");

      // Use MatchListService to load matches
      const matchListService = ServiceFactory.getMatchListService(supabase);

      let clubId: string | null = null;
      let teamId: string | null = null;

      // Load teams FIRST so teamId is validated before checking for an active match
      if (user && currentClub) {
        clubId = currentClub.id;

        logInfo("DashboardScreen", "📌 Using current club from context", {
          clubId: currentClub.id,
          clubName: currentClub.name,
        });

        try {
          // Load teams for the club - only approved teams where user is owner
          const teamService = ServiceFactory.getTeamService(supabase);
          const clubTeams = await teamService.getClubTeams(clubId);

          // Filter to only show approved teams where user is the owner
          const myApprovedTeams = clubTeams.filter(
            (team) =>
              team.ownerId === user.id && team.status === TeamStatus.APPROVED
          );

          logInfo("DashboardScreen", "✅ Teams fetched", {
            clubId: clubId,
            totalTeams: clubTeams.length,
            myApprovedTeams: myApprovedTeams.length,
            teamNames: myApprovedTeams.map((t) => t.name),
          });

          setTeams(myApprovedTeams);

          // Select first team if available and no team is selected
          if (myApprovedTeams.length > 0) {
            // Check if activeTeamId is set and is in the list of approved teams
            const currentActiveTeamId = activeTeamIdRef.current;
            const isActiveTeamValid = currentActiveTeamId && myApprovedTeams.some(t => t.id === currentActiveTeamId);

            if (isActiveTeamValid) {
              // Use the existing valid activeTeamId
              teamId = currentActiveTeamId;
              logInfo("DashboardScreen", "Using existing activeTeamId", { teamId });
            } else if (!currentActiveTeamId) {
              // Only set activeTeamId if it's null (first time)
              teamId = myApprovedTeams[0].id;
              await setActiveTeamId(teamId);
              logInfo("DashboardScreen", "First time - selecting first team", { teamId });
            } else {
              // activeTeamId is set but not valid (team was deleted?) - reset to first team
              teamId = myApprovedTeams[0].id;
              await setActiveTeamId(teamId);
              logInfo("DashboardScreen", "activeTeamId not valid - resetting to first team", {
                oldTeamId: currentActiveTeamId,
                newTeamId: teamId
              });
            }
          }
        } catch (error) {
          logError("DashboardScreen", "❌ Error loading teams", { error });
        }
      }

      // Check for active match to resume AFTER teams are validated
      // For authenticated users, only check if the user has a valid team — prevents showing
      // another team's match when activeTeamId is stale or the user has no team
      if (!skipActiveMatchCheck && (isGuest || teamId)) {
        const activeMatch = await matchListService.findActiveMatch(
          isGuest ? GUEST_IDS.CLUB : clubId ?? undefined,
          isGuest ? undefined : teamId ?? undefined
        );
        if (activeMatch) {
          logInfo("DashboardScreen", "🎮 Active match found", {
            matchId: activeMatch.id,
            opponent: activeMatch.opponent_name,
          });
          setLiveMatchToResume(activeMatch);
        }
      }

      // Load all matches from both sources (AFTER loading club and team)
      logInfo("DashboardScreen", "📡 Loading matches");
      const allMatches = await matchListService.loadAllMatches(
        user?.id || null,
        clubId,
        teamId
      );

      logInfo("DashboardScreen", "✅ Matches loaded", {
        totalCount: allMatches.length,
      });

      setMatches(allMatches);
    } catch (error) {
      logError("DashboardScreen", "❌ Error loading dashboard data", { error });
      showErrorAlert({
        messageKey: "dashboard.errors.loadFailed",
        error,
        context: "DashboardScreen",
        showRetry: true,
        onRetry: () => loadDashboardData(),
      });
    } finally {
      setLoading(false);
    }
  };

  /**
   * Signs out the current user and navigates to Auth screen
   */
  const handleSignOut = async () => {
    posthog?.capture(ANALYTICS_EVENTS.USER_LOGGED_OUT);
    await signOut();
    navigation.navigate("Auth");
  };

  const handleDeleteAccount = () => {
    setShowProfileMenu(false);
    Alert.alert(
      t("dashboard.alerts.deleteAccount.title"),
      t("dashboard.alerts.deleteAccount.message"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("dashboard.alerts.deleteAccount.continue"),
          style: "destructive",
          onPress: () => {
            Alert.alert(
              t("dashboard.alerts.deleteAccount.confirmTitle"),
              t("dashboard.alerts.deleteAccount.confirmMessage"),
              [
                { text: t("common.cancel"), style: "cancel" },
                {
                  text: t("dashboard.alerts.deleteAccount.confirmButton"),
                  style: "destructive",
                  onPress: async () => {
                    setIsDeletingAccount(true);
                    const { error, errorCode } = await deleteAccount();
                    setIsDeletingAccount(false);

                    if (error) {
                      posthog?.capture(ANALYTICS_EVENTS.ACCOUNT_DELETION_BLOCKED, { error_code: errorCode ?? null });
                      if (errorCode === "club_owner") {
                        Alert.alert(
                          t("dashboard.alerts.deleteAccount.blockedTitle"),
                          t("dashboard.alerts.deleteAccount.blockedMessage")
                        );
                      } else {
                        Alert.alert(
                          t("common.error"),
                          t("common.genericErrorRetry")
                        );
                      }
                      return;
                    }

                    posthog?.capture(ANALYTICS_EVENTS.ACCOUNT_DELETED);
                    await signOut();
                    navigation.navigate("Auth");
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  /**
   * Resumes an active/unfinished match
   * Navigates to LiveMatch screen with the match ID
   */
  const handleResumeMatch = () => {
    if (liveMatchToResume) {
      // Navigate to LiveMatch with the resume data
      navigation.navigate("LiveMatch", { matchId: liveMatchToResume.id });
      setLiveMatchToResume(null);
      setIsNewMatchFlow(false);
    }
  };

  /**
   * Abandons an active match after confirmation
   * Deletes the match and all associated data from the database
   */
  const handleAbandonMatch = async () => {
    if (!liveMatchToResume) return;

    Alert.alert(
      t("dashboard.alerts.abandonMatch.title"),
      t("dashboard.alerts.abandonMatch.message"),
      [
        {
          text: t("common.cancel"),
          style: "cancel",
        },
        {
          text: t("dashboard.alerts.abandonMatch.confirmButton"),
          style: "destructive",
          onPress: async () => {
            try {
              const matchListService = ServiceFactory.getMatchListService(supabase);

              // Delete all match data (actions and players are cascade deleted via FOREIGN KEY)
              await matchListService.deleteMatch(liveMatchToResume, user?.id);

              posthog?.capture(ANALYTICS_EVENTS.MATCH_ABANDONED, { reason: ANALYTICS_MATCH_ABANDON_REASON.MANUAL });

              // Remove from state
              setLiveMatchToResume(null);
              setIsNewMatchFlow(false);

              // Refresh dashboard data (skip active match check since we just deleted it)
              loadDashboardData(true);
            } catch (error) {
              logError("DashboardScreen", "❌ Failed to abandon match", { error });
              Alert.alert(
                t("common.error"),
                t("dashboard.alerts.abandonMatch.errorMessage")
              );
            }
          },
        },
      ]
    );
  };

  /**
   * Handles "New Match" button click
   * Checks for match limit, active matches and shows modal if needed
   * Otherwise navigates to NewMatch screen
   */
  const handleNewMatchClick = async () => {
    // Check match limit for guest and freemium users
    const limits = isGuest ? { ...NOT_CONNECTED_LIMITS, maxLocalMatches: guestMaxLocalMatches } : (currentClub?.subscriptionTier ? SUBSCRIPTION_LIMITS[currentClub.subscriptionTier] : { ...NOT_CONNECTED_LIMITS, maxLocalMatches: guestMaxLocalMatches });
    const currentMatchCount = matches.length;

    logInfo("DashboardScreen", "🔍 Checking match limit", {
      isGuest,
      currentMatchCount,
      maxLocalMatches: limits.maxLocalMatches,
      subscriptionTier: currentClub?.subscriptionTier || "none"
    });

    // Check if limit is reached
    if (currentMatchCount >= limits.maxLocalMatches) {
      logWarn("DashboardScreen", "⚠️ Match limit reached", {
        currentMatchCount,
        maxLocalMatches: limits.maxLocalMatches
      });
      posthog?.capture(ANALYTICS_EVENTS.MATCH_LIMIT_REACHED, {
        is_guest: isGuest,
        current_match_count: currentMatchCount,
        max_local_matches: limits.maxLocalMatches,
      });
      setShowMatchLimitModal(true);
      return;
    }

    // Check if there's an active match for the current context
    const matchListService = ServiceFactory.getMatchListService(supabase);
    const activeMatch = await matchListService.findActiveMatch(
      isGuest ? GUEST_IDS.CLUB : currentClub?.id,
      isGuest ? undefined : activeTeamId ?? undefined
    );

    if (activeMatch) {
      // Show popup with live match (from "Nouveau match" button)
      setIsNewMatchFlow(true);
      setLiveMatchToResume(activeMatch);
      return;
    }
    // No active match, proceed to new match screen
    navigation.navigate("NewMatch", { teamId: activeTeamId });
  };

  /**
   * Confirms abandoning active match to create a new one
   * Shows confirmation dialog and navigates to NewMatch screen if confirmed
   */
  const handleNewMatchConfirm = async () => {
    if (!liveMatchToResume) return;

    Alert.alert(
      t("dashboard.alerts.newMatchConfirm.title"),
      t("dashboard.alerts.newMatchConfirm.message"),
      [
        {
          text: t("common.cancel"),
          style: "cancel",
        },
        {
          text: t("dashboard.alerts.newMatchConfirm.confirmButton"),
          style: "destructive",
          onPress: async () => {
            try {
              const matchListService = ServiceFactory.getMatchListService(supabase);

              // Delete the active match
              await matchListService.deleteMatch(liveMatchToResume, user?.id);

              posthog?.capture(ANALYTICS_EVENTS.MATCH_ABANDONED, { reason: ANALYTICS_MATCH_ABANDON_REASON.NEW_MATCH });

              // Close popup
              setLiveMatchToResume(null);
              setIsNewMatchFlow(false);

              // Navigate to new match screen
              navigation.navigate("NewMatch", { teamId: activeTeamId });
            } catch (error) {
              logError("DashboardScreen", "❌ Failed to abandon match", { error });
              Alert.alert(
                t("common.error"),
                t("dashboard.alerts.abandonMatch.errorMessage")
              );
            }
          },
        },
      ]
    );
  };

  /**
   * Formats a date string using the active app locale (e.g., "15 janv. 2025" / "Jan 15, 2025")
   * @param dateString - ISO date string
   * @returns Formatted date string
   */
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString(INTL_LOCALES[i18n.language as SupportedLanguage] ?? INTL_LOCALES.fr, {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  // Filter matches based on selected team
  const filteredMatches =
    currentClub && activeTeamId
      ? matches.filter((m) => m.team_id === activeTeamId)
      : matches;

  const recentMatches = filteredMatches
    .filter((m) => m.status === MatchStatus.COMPLETED)
    .sort(
      (a, b) =>
        new Date(b.ended_at || b.created_at).getTime() -
        new Date(a.ended_at || a.created_at).getTime()
    )
    .slice(0, 3);

  // Calculate stats based on filtered matches
  const completedMatches = filteredMatches.filter(
    (m) => m.status === MatchStatus.COMPLETED
  );
  const wins = completedMatches.filter(
    (m) =>
      m.my_team_score !== undefined &&
      m.opponent_score !== undefined &&
      m.my_team_score > m.opponent_score
  ).length;
  const losses = completedMatches.filter(
    (m) =>
      m.my_team_score !== undefined &&
      m.opponent_score !== undefined &&
      m.my_team_score < m.opponent_score
  ).length;

  const activeTeamName = teams.find((t) => t.id === activeTeamId)?.name;

  /**
   * Toggles between light and dark theme
   */
  const handleToggleTheme = () => {
    const nextMode = isDark ? "light" : "dark";
    posthog?.capture(ANALYTICS_EVENTS.THEME_TOGGLED, { mode: nextMode });
    setThemeMode(nextMode);
  };

  /**
   * Export logs for debugging - sends last 2000 log lines to Sentry
   */
  const handleExportLogs = async () => {
    try {
      setShowProfileMenu(false);

      Alert.alert(
        t("dashboard.alerts.exportLogs.title"),
        t("dashboard.alerts.exportLogs.message"),
        [
          {
            text: t("common.cancel"),
            style: "cancel",
          },
          {
            text: t("common.send"),
            onPress: async () => {
              try {
                const result = await sendLogsToSentry(2000);

                if (result && result.success) {
                  Alert.alert(
                    t("common.success"),
                    `${result.message}\n\nEvent ID: ${result.eventId}`
                  );
                } else {
                  Alert.alert(
                    t("common.error"),
                    result?.message || t("dashboard.alerts.exportLogs.errorMessage")
                  );
                }
              } catch (error) {
                logError("DashboardScreen", "❌ Error sending logs to Sentry", { error });
                Alert.alert(
                  t("common.error"),
                  t("dashboard.alerts.exportLogs.errorMessage")
                );
              }
            },
          },
        ]
      );
    } catch (error) {
      logError("DashboardScreen", "❌ Error in handleExportLogs", { error });
    }
  };

  /**
   * Opens club switcher modal
   */
  const handleOpenClubSwitcher = () => {
    setShowProfileMenu(false);
    setShowClubSwitcher(true);
  };

  /**
   * Ouvre le panneau des comptes officiels. L'app n'exposait aucun lien vers les
   * reseaux : un utilisateur n'avait donc aucun moyen de decouvrir les comptes
   * depuis l'application. Un panneau plutot qu'une Alert, car Alert est limite a
   * trois boutons sous Android et il y a trois reseaux plus la fermeture.
   */
  const handleOpenSocialLinks = () => {
    setShowProfileMenu(false);
    setShowSocialLinks(true);
  };

  const handleOpenSocialLink = async (url: string) => {
    setShowSocialLinks(false);
    try {
      await Linking.openURL(url);
    } catch (error) {
      // Un lien casse ne doit pas faire planter le menu.
      logWarn("DashboardScreen", "Unable to open social link", { url, error });
    }
  };

  /**
   * Switches to a different club
   */
  const handleSwitchClub = async (clubId: string) => {
    setShowClubSwitcher(false);

    const selectedClub = allClubs.find((c) => c.id === clubId);
    if (selectedClub) {
      await setGlobalCurrentClub(selectedClub);
      // Data will reload automatically via useFocusEffect watching currentClub
    }
  };

  /**
   * Creates a new club
   * Only club owners can create additional clubs
   */
  const handleCreateNewClub = () => {
    setShowClubSwitcher(false);

    // Check if user is owner of current club
    const isOwner = currentClub?.ownerId === user?.id;

    if (!isOwner && currentClub) {
      Alert.alert(
        t("dashboard.alerts.createClubBlocked.title"),
        t("dashboard.alerts.createClubBlocked.message"),
        [{ text: t("common.ok") }]
      );
      return;
    }

    // Écran dédié plein écran (hors tab bar)
    navigation.navigate(ROUTES.CLUB_FORM, { mode: "create" });
  };

  /**
   * Navigates to match details screen
   * Data loading is handled by MatchDetailsScreen itself
   * @param match - The match to view details for
   */
  const navigateToMatchDetails = (match: Match) => {
    navigation.navigate(ROUTES.MATCH_DETAILS as never, {
      match,
    } as never);
  };

  /**
   * Closes the guest welcome modal
   */
  const handleCloseGuestWelcome = () => {
    setShowGuestWelcome(false);
  };

  if (loading) {
    return (
      <View
        style={[
          styles.container,
          {
            backgroundColor: colors.background,
            justifyContent: "center",
            alignItems: "center",
          },
        ]}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <>
      {/* Guest Welcome Modal */}
      <GuestWelcomeModal
        visible={showGuestWelcome}
        onClose={handleCloseGuestWelcome}
        maxLocalMatches={guestMaxLocalMatches}


      />

      {/* Match Limit Modal */}
      <MatchLimitModal
        visible={showMatchLimitModal}
        isConnected={!isGuest}
        currentCount={matches.length}
        maxCount={isGuest ? guestMaxLocalMatches : (currentClub?.subscriptionTier ? SUBSCRIPTION_LIMITS[currentClub.subscriptionTier].maxLocalMatches : guestMaxLocalMatches)}
        onClose={() => setShowMatchLimitModal(false)}
        onLogin={() => navigation.navigate(ROUTES.LOGIN)}
        onUpgrade={() => {
          // TODO: Navigate to subscription screen
          Alert.alert(t("common.info"), t("dashboard.alerts.upgrade.message"));
        }}
      />

      {/* Resume Match Modal */}
      <DashboardResumeMatchModal
        visible={!!liveMatchToResume}
        match={liveMatchToResume}
        colors={colors}
        isNewMatchFlow={isNewMatchFlow}
        onResume={handleResumeMatch}
        onAbandon={handleAbandonMatch}
        onNewMatch={handleNewMatchConfirm}
        onClose={() => {
          setLiveMatchToResume(null);
          setIsNewMatchFlow(false);
        }}
      />

      {/* Team Switcher Modal */}
      <DashboardTeamSwitcherModal
        visible={showTeamSwitcher}
        teams={teams}
        activeTeamId={activeTeamId}
        colors={colors}
        onSelect={(teamId) => {
          setShowTeamSwitcher(false);
          if (teamId !== activeTeamId) {
            posthog?.capture(ANALYTICS_EVENTS.TEAM_CHANGED, { team_id: teamId, club_id: currentClub?.id ?? null });
            setActiveTeamId(teamId);
          }
        }}
        onClose={() => setShowTeamSwitcher(false)}
      />

      {/* Profile Menu Modal */}
      <Modal
        visible={showProfileMenu}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowProfileMenu(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowProfileMenu(false)}
        >
          <View style={styles.profileMenuContainer}>
            <View
              style={[
                styles.profileMenu,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <TouchableOpacity
                style={styles.profileMenuItem}
                onPress={handleExportLogs}
              >
                <MaterialCommunityIcons
                  name="file-download-outline"
                  size={20}
                  color={colors.text.primary}
                />
                <Text style={[styles.profileMenuItemText, { color: colors.text.primary }]}>
                  {t("dashboard.profileMenu.exportLogs")}
                </Text>
              </TouchableOpacity>

              {!isGuest && isAdmin && (
                <TouchableOpacity
                  style={styles.profileMenuItem}
                  onPress={() => {
                    setShowProfileMenu(false);
                    navigation.navigate("SentryTest");
                  }}
                >
                  <MaterialCommunityIcons
                    name="bug-outline"
                    size={20}
                    color={colors.text.primary}
                  />
                  <Text style={[styles.profileMenuItemText, { color: colors.text.primary }]}>
                    {t("dashboard.profileMenu.testSentry")}
                  </Text>
                </TouchableOpacity>
              )}

              {!isGuest && isAdmin && (
                <TouchableOpacity
                  style={styles.profileMenuItem}
                  onPress={handleOpenClubSwitcher}
                >
                  <MaterialCommunityIcons
                    name="swap-horizontal"
                    size={20}
                    color={colors.text.primary}
                  />
                  <Text style={[styles.profileMenuItemText, { color: colors.text.primary }]}>
                    {t("dashboard.profileMenu.switchClub")}
                  </Text>
                </TouchableOpacity>
              )}

              <View style={[styles.profileMenuSeparator, { backgroundColor: colors.border }]} />
              <TouchableOpacity
                style={styles.profileMenuItem}
                onPress={handleOpenSocialLinks}
              >
                <MaterialCommunityIcons
                  name="share-variant-outline"
                  size={20}
                  color={colors.text.primary}
                />
                <Text style={[styles.profileMenuItemText, { color: colors.text.primary }]}>
                  {t("dashboard.profileMenu.followUs")}
                </Text>
              </TouchableOpacity>

              {!isGuest && (
                <>
                  <View style={[styles.profileMenuSeparator, { backgroundColor: colors.border }]} />
                  <TouchableOpacity
                    style={styles.profileMenuItem}
                    onPress={handleDeleteAccount}
                    disabled={isDeletingAccount}
                  >
                    <MaterialCommunityIcons
                      name="account-remove-outline"
                      size={20}
                      color={STATUS_COLORS.error}
                    />
                    <Text style={[styles.profileMenuItemText, { color: "#E53935" }]}>
                      {isDeletingAccount
                        ? t("dashboard.profileMenu.deletingAccount")
                        : t("dashboard.profileMenu.deleteAccount")}
                    </Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Social Links Modal */}
      <Modal
        visible={showSocialLinks}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowSocialLinks(false)}
      >
        <View style={styles.clubSwitcherOverlay}>
          <View
            style={[
              styles.clubSwitcherContainer,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                // Keeps the last network clear of the home indicator.
                paddingBottom: insets.bottom + sp.md,
              },
            ]}
          >
            <View style={styles.clubSwitcherHeader}>
              <Text style={[styles.clubSwitcherTitle, { color: colors.text.primary }]}>
                {t("dashboard.socialLinks.title")}
              </Text>
              <TouchableOpacity onPress={() => setShowSocialLinks(false)}>
                <MaterialCommunityIcons
                  name="close"
                  size={24}
                  color={colors.text.secondary}
                />
              </TouchableOpacity>
            </View>

            <Text style={[styles.socialLinksMessage, { color: colors.text.secondary }]}>
              {t("dashboard.socialLinks.message")}
            </Text>

            {SOCIAL_LINKS.map((network) => (
              <TouchableOpacity
                key={network.key}
                style={styles.profileMenuItem}
                onPress={() => handleOpenSocialLink(network.url)}
              >
                <MaterialCommunityIcons
                  name={network.icon}
                  size={22}
                  color={colors.text.primary}
                />
                <Text
                  style={[
                    styles.profileMenuItemText,
                    styles.socialLinkLabel,
                    { color: colors.text.primary },
                  ]}
                >
                  {t(`dashboard.socialLinks.${network.key}`)}
                </Text>
                <MaterialCommunityIcons
                  name="open-in-new"
                  size={16}
                  color={colors.text.secondary}
                />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

      {/* Club Switcher Modal */}
      <Modal
        visible={showClubSwitcher}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowClubSwitcher(false)}
      >
        <View style={styles.clubSwitcherOverlay}>
          <View
            style={[
              styles.clubSwitcherContainer,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.clubSwitcherHeader}>
              <Text style={[styles.clubSwitcherTitle, { color: colors.text.primary }]}>
                {t("dashboard.clubSwitcher.title")}
              </Text>
              <TouchableOpacity onPress={() => setShowClubSwitcher(false)}>
                <MaterialCommunityIcons
                  name="close"
                  size={24}
                  color={colors.text.secondary}
                />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.clubSwitcherList}>
              {allClubs.map((userClub) => (
                <TouchableOpacity
                  key={userClub.id}
                  style={[
                    styles.clubSwitcherItem,
                    {
                      backgroundColor:
                        currentClub?.id === userClub.id
                          ? isDark
                            ? `${colors.primary}33`
                            : `${colors.primary}1A`
                          : "transparent",
                      borderColor: colors.border,
                    },
                  ]}
                  onPress={() => handleSwitchClub(userClub.id)}
                >
                  <View style={styles.clubSwitcherItemLeft}>
                    <ClubLogoImage
                      logoUrl={userClub.logoUrl}
                      style={styles.clubSwitcherLogo}
                      placeholderStyle={styles.clubSwitcherLogoPlaceholder}
                      iconColor={colors.text.secondary}
                      placeholderBgColor={colors.surfaceVariant}
                    />
                    <View>
                      <Text
                        style={[
                          styles.clubSwitcherItemName,
                          { color: colors.text.primary },
                        ]}
                      >
                        {userClub.name}
                      </Text>
                      <Text
                        style={[
                          styles.clubSwitcherItemAcronym,
                          { color: colors.text.secondary },
                        ]}
                      >
                        {userClub.acronym}
                      </Text>
                    </View>
                  </View>
                  {currentClub?.id === userClub.id && (
                    <MaterialCommunityIcons
                      name="check-circle"
                      size={24}
                      color={colors.primary}
                    />
                  )}
                </TouchableOpacity>
              ))}

              <TouchableOpacity
                style={[
                  styles.clubSwitcherCreateButton,
                  { backgroundColor: colors.primary },
                ]}
                onPress={handleCreateNewClub}
              >
                <MaterialCommunityIcons
                  name="plus-circle-outline"
                  size={20}
                  color={colors.text.primary}
                />
                <Text
                  style={[
                    styles.clubSwitcherCreateButtonText,
                    { color: colors.text.primary },
                  ]}
                >
                  {t("dashboard.clubSwitcher.createNewClub")}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
      >
        <View style={[styles.content, { padding: sp.lg, paddingTop: sp.md }]}>
          {/* Header */}
          <View style={[styles.header, { marginBottom: isCompact ? sp.lg : sp.xl }]}>
            <View style={styles.headerLeft}>
              <Text style={[styles.greeting, { color: colors.text.primary, fontSize: font.xxl }]}>
                {t("dashboard.greeting")} {"\n"}
                <Text style={{ color: colors.primary }}>{userName}</Text>
              </Text>
              <Text
                style={[styles.subGreeting, { color: colors.text.secondary, fontSize: font.md }]}
              >
                {t("dashboard.subGreeting")}
              </Text>
            </View>

            <View style={styles.headerRight}>
              <LanguageSelector />

              <TouchableOpacity
                onPress={handleToggleTheme}
                style={[
                  styles.iconButton,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name={isDark ? "white-balance-sunny" : "moon-waning-crescent"}
                  size={20}
                  color={colors.text.primary}
                />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleSignOut}
                style={[
                  styles.iconButton,
                  {
                    backgroundColor: colors.surfaceVariant,
                    borderColor: colors.border,
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name="logout"
                  size={20}
                  color={colors.error}
                />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  posthog?.capture(ANALYTICS_EVENTS.PROFILE_MENU_OPENED);
                  setShowProfileMenu(true);
                }}
                style={[
                  styles.clubLogo,
                  {
                    backgroundColor: colors.surfaceVariant,
                    borderColor:
                      colors.primary,
                  },
                ]}
              >
                {clubLogoUrl ? (
                  <Image
                    source={{ uri: clubLogoUrl }}
                    style={styles.clubLogoImage}
                  />
                ) : (
                  <Image
                    source={COACH_ASSISTANT_LOGO_MARGIN}
                    style={styles.clubLogoImage}
                  />
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* No Club/Team CTA - Only for non-guests who haven't set up a club/team yet */}
          {(!currentClub || teams.length === 0) && !isGuest && (
            <View
              style={[
                styles.ctaCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.ctaIconContainer,
                  {
                    backgroundColor: isDark
                      ? `${colors.primary}33`
                      : `${colors.primary}1A`,
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name={!currentClub ? "shield-outline" : "account-group"}
                  size={24}
                  color={colors.primary}
                />
              </View>
              <Text style={[styles.ctaTitle, { color: colors.text.primary }]}>
                {!currentClub
                  ? t("dashboard.ctaJoinOrCreateClub")
                  : t("dashboard.ctaCreateFirstTeam")}
              </Text>
              <Text
                style={[
                  styles.ctaDescription,
                  { color: colors.text.secondary },
                ]}
              >
                {!currentClub
                  ? t("dashboard.ctaDescriptionNoClub")
                  : t("dashboard.ctaDescriptionNoTeam")}
              </Text>
              <TouchableOpacity
                style={[
                  styles.ctaPrimaryButton,
                  {
                    backgroundColor: colors.button.secondary,
                  },
                ]}
                onPress={() => navigation.navigate("Club")}
              >
                <Text
                  style={[
                    styles.ctaPrimaryButtonText,
                    {
                      color: colors.text.primary,
                    },
                  ]}
                >
                  {t("dashboard.ctaStart")}
                </Text>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={16}
                  color={colors.text.primary}
                />
              </TouchableOpacity>
            </View>
          )}

          {/* Quick Stats & Team Selector - Displayed for Club Users OR Guests */}
          {(currentClub || isGuest) && (
            <>
              {/* Team Selector (Only if club exists) */}
              {currentClub && teams.length > 0 && (
                <TouchableOpacity
                  style={[
                    styles.teamSelector,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    },
                  ]}
                  disabled={teams.length < 2}
                  onPress={() => setShowTeamSwitcher(true)}
                >
                  <View style={styles.teamSelectorIcon}>
                    <JerseyIconSimple width={30} height={30} />
                  </View>
                  <Text style={[styles.teamSelectorLabel, { color: colors.text.primary }]}>
                    {teams.find(team => team.id === activeTeamId)?.name || t("dashboard.selectTeamPlaceholder")}
                  </Text>
                  {teams.length > 1 && (
                    <MaterialCommunityIcons
                      name="chevron-down"
                      size={24}
                      color={colors.text.secondary}
                    />
                  )}
                </TouchableOpacity>
              )}

              {/* Guest Label if no club */}
              {isGuest && (
                <View
                  style={[
                    styles.guestBanner,
                    {
                      backgroundColor: isDark
                        ? `${colors.primary}1A`
                        : `${colors.primary}1A`,
                      borderColor: isDark
                        ? `${colors.primary}33`
                        : `${colors.primary}33`,
                    },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="clock-outline"
                    size={16}
                    color={colors.primary}
                  />
                  <Text
                    style={[
                      styles.guestBannerText,
                      {
                        color: colors.warning,
                      },
                    ]}
                  >
                    {t("dashboard.guestBanner")}
                  </Text>
                </View>
              )}

              {/* Stats Cards */}
              <DashboardStatsCards
                totalMatches={filteredMatches.length}
                wins={wins}
                losses={losses}
                colors={colors}
              />

              {/* Action Bar - New Match Button - Show for authenticated users with teams OR guests */}
              {(teams.length > 0 || isGuest) && (
                <TouchableOpacity
                  style={[styles.newMatchButton, { backgroundColor: colors.primary, padding: sp.lg, marginBottom: isCompact ? sp.lg : sp.xxl }]}
                  onPress={handleNewMatchClick}
                >
                  <View style={styles.newMatchButtonLeft}>
                    <Text style={[styles.newMatchButtonTitle, { fontSize: font.xl }]}>
                      {t("dashboard.newMatchButtonTitle")}
                    </Text>
                    <Text style={[styles.newMatchButtonSubtitle, { fontSize: font.md }]}>
                      {isGuest
                        ? t("dashboard.newMatchButtonSubtitleGuest")
                        : t("dashboard.newMatchButtonSubtitleTeam", { team: activeTeamName })}
                    </Text>
                  </View>
                  <View style={styles.newMatchButtonIcon}>
                    <MaterialCommunityIcons
                      name="plus"
                      size={24}
                      color="#FFFFFF"
                    />
                  </View>
                </TouchableOpacity>
              )}

              {/* Recent History */}
              <DashboardRecentMatches
                matches={recentMatches}
                colors={colors}
                onMatchPress={navigateToMatchDetails}
                onViewAllPress={() => navigation.navigate("History")}
                formatDate={formatDate}
              />
            </>
          )}
        </View>
      </ScrollView>
      <BannerAdView />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {},
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  headerLeft: {
    flex: 1,
  },
  greeting: {
    fontWeight: "bold",
    lineHeight: 32,
  },
  subGreeting: {
    marginTop: 4,
  },
  headerRight: {
    flexDirection: "row",
    gap: 8,
  },
  iconButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  clubLogo: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  clubLogoImage: {
    width: "100%",
    height: "100%",
  },
  ctaCard: {
    padding: 24,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 32,
  },
  ctaIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  ctaTitle: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 8,
  },
  ctaDescription: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  ctaPrimaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 8,
    gap: 4,
  },
  ctaPrimaryButtonText: {
    fontSize: 16,
    fontWeight: "bold",
  },
  teamSelector: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    paddingLeft: 12,
    paddingRight: 12,
    minHeight: 58,
    marginBottom: 16,
  },
  teamSelectorIcon: {
    marginRight: 8,
  },
  teamSelectorLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: "600",
    marginRight: 8,
  },
  guestBanner: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
    gap: 8,
  },
  guestBannerText: {
    fontSize: 14,
    fontWeight: "500",
    flex: 1,
  },
  newMatchButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 16,
  },
  newMatchButtonLeft: {
    flex: 1,
  },
  newMatchButtonTitle: {
    fontWeight: "bold",
    color: "#FFFFFF",
    marginBottom: 4,
  },
  newMatchButtonSubtitle: {
    color: "#FFFFFFCC",
  },
  newMatchButtonIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#FFFFFF33",
    alignItems: "center",
    justifyContent: "center",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-start",
    alignItems: "flex-end",
    paddingTop: 70,
    paddingRight: 24,
  },
  profileMenuContainer: {
    minWidth: 200,
  },
  profileMenu: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 5,
  },
  profileMenuItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    paddingHorizontal: 16,
    gap: 12,
  },
  profileMenuItemText: {
    fontSize: 16,
    fontWeight: "500",
  },
  profileMenuSeparator: {
    height: 1,
    marginHorizontal: 16,
  },
  // Pushes the "open in new" icon to the right edge, aligned across networks.
  socialLinkLabel: {
    flex: 1,
  },
  socialLinksMessage: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 8,
    fontSize: 14,
    lineHeight: 20,
  },
  clubSwitcherOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  clubSwitcherContainer: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    maxHeight: "80%",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 5,
  },
  clubSwitcherHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.1)",
  },
  clubSwitcherTitle: {
    fontSize: 20,
    fontWeight: "bold",
  },
  clubSwitcherList: {
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  clubSwitcherItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
  },
  clubSwitcherItemLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  clubSwitcherLogo: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  clubSwitcherLogoPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  clubSwitcherItemName: {
    fontSize: 16,
    fontWeight: "600",
  },
  clubSwitcherItemAcronym: {
    fontSize: 14,
    marginTop: 2,
  },
  clubSwitcherCreateButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 12,
    marginTop: 8,
    marginBottom: 16,
  },
  clubSwitcherCreateButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
});
