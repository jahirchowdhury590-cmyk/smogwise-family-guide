import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock3,
  CloudFog,
  Copy,
  Droplets,
  HeartPulse,
  House,
  Leaf,
  LoaderCircle,
  MapPin,
  ShieldCheck,
  Sparkles,
  Sun,
  Wind,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  createSavedProfilePayload,
  getOrCreateProfileUserId,
  loadProfile,
  restoreSavedProfile,
  saveProfile,
} from "@/lib/api";
import {
  AQI_DETAILS,
  AQI_LEVELS,
  createFallbackPlan,
  createOfflineResponse,
  getAdviceSourceLabel,
  getRecommendationPlan,
  type AirProfile,
  type AqiLevel,
  type RecommendationAction,
  type RecommendationPlan,
  type RecommendationSection,
  type SensitiveMember,
  type LiveAirQualityResponse,
} from "@/lib/air-quality";

const CITIES = ["Kolkata", "New Delhi", "Bardhaman", "Mumbai", "Bengaluru"];

const DEFAULT_PROFILE: AirProfile = {
  city: "New Delhi",
  aqiLevel: "severe",
  lifestyle: {
    sensitiveMembers: ["None"],
    dailyOutdoorCommute: "15–30 min",
    ventilationType: "Mixed",
  },
};

const SECTION_META: Record<
  RecommendationSection,
  { label: string; title: string; description: string; icon: typeof Wind }
> = {
  indoor: {
    label: "Indoor air",
    title: "Make your rooms a little safer",
    description: "Small changes that limit what follows you indoors.",
    icon: House,
  },
  routine: {
    label: "Daily routine",
    title: "A lower-exposure day",
    description: "A practical rhythm from the first forecast to bedtime.",
    icon: Clock3,
  },
  alternatives: {
    label: "Smarter swaps",
    title: "Better choices, clearer impact",
    description: "Small household swaps with benefits you can feel.",
    icon: Leaf,
  },
};

const SENSITIVE_MEMBERS: SensitiveMember[] = ["Kids", "Elderly", "Asthma", "None"];
const CIRCUMFERENCE = 2 * Math.PI * 45;
const METER_PROGRESS: Record<AqiLevel, number> = {
  good: 0.25,
  moderate: 0.5,
  poor: 0.75,
  severe: 0.92,
};

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "SmogShield AI — Urban Air Quality Assistant" },
      {
        name: "description",
        content:
          "Personalized indoor air tips, daily routines, and lower-emission choices for Indian families navigating winter smog.",
      },
      { property: "og:title", content: "SmogShield AI — Urban Air Quality Assistant" },
      {
        property: "og:description",
        content:
          "A practical, family-focused plan for cleaner indoor air and lower exposure on polluted days.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const [profile, setProfile] = useState<AirProfile>(DEFAULT_PROFILE);
  const [plan, setPlan] = useState<RecommendationPlan>(() => createFallbackPlan(DEFAULT_PROFILE));
  const [apiResponse, setApiResponse] = useState<LiveAirQualityResponse>(() =>
    createOfflineResponse(DEFAULT_PROFILE),
  );
  const [activeSection, setActiveSection] = useState<RecommendationSection>("indoor");
  const [completed, setCompleted] = useState<Record<string, boolean>>({});
  const [isGenerating, setIsGenerating] = useState(false);
  const [recommendationSource, setRecommendationSource] = useState<"demo" | "api">("demo");
  const [shareStatus, setShareStatus] = useState<"idle" | "copied" | "error">("idle");
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const [profileLoadStatus, setProfileLoadStatus] = useState<"loading" | "loaded" | "empty" | "error">("loading");
  const [profileSaveStatus, setProfileSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [profileMessage, setProfileMessage] = useState("");
  const hasEditedProfile = useRef(false);

  const allActions = useMemo(
    () => [...plan.indoor, ...plan.routine, ...plan.alternatives],
    [plan],
  );
  const doneCount = allActions.filter((action) => completed[action.id]).length;
  const progress = allActions.length ? (doneCount / allActions.length) * 100 : 0;
  const responseAqiLevel =
    AQI_LEVELS.find((level) => level.label.toLowerCase() === apiResponse.aqiSeverity.toLowerCase())
      ?.id ?? profile.aqiLevel;
  const ringOffset = CIRCUMFERENCE * (1 - METER_PROGRESS[responseAqiLevel]);
  const adviceSource = getAdviceSourceLabel(recommendationSource, apiResponse.source);

  useEffect(() => {
    let active = true;

    const fetchSavedProfile = async () => {
      try {
        const userId = getOrCreateProfileUserId();
        if (active) setProfileUserId(userId);
        const result = await loadProfile(userId);
        const restored = restoreSavedProfile(result.data, DEFAULT_PROFILE);
        if (!active) return;
        if (!restored) {
          setProfileLoadStatus("empty");
          return;
        }
        setProfileLoadStatus("loaded");
        setProfileMessage(result.message || "Saved profile loaded.");
        if (!hasEditedProfile.current) {
          setProfile(restored.profile);
          setCompleted(restored.checklist);
          setPlan(restored.actionPlan ?? createFallbackPlan(restored.profile));
          setApiResponse(createOfflineResponse(restored.profile));
          setRecommendationSource("demo");
        }
      } catch (error) {
        if (!active) return;
        setProfileLoadStatus("error");
        setProfileMessage(error instanceof Error ? error.message : "Could not load your saved profile.");
      }
    };

    void fetchSavedProfile();
    return () => {
      active = false;
    };
  }, []);

  const updateProfile = (updates: Partial<AirProfile>) => {
    hasEditedProfile.current = true;
    setProfile((current) => ({ ...current, ...updates }));
  };

  const updateLifestyle = (
    updates: Partial<AirProfile["lifestyle"]>,
  ) => {
    hasEditedProfile.current = true;
    setProfile((current) => ({
      ...current,
      lifestyle: { ...current.lifestyle, ...updates },
    }));
  };

  const toggleMember = (member: SensitiveMember) => {
    hasEditedProfile.current = true;
    setProfile((current) => {
      const currentMembers = current.lifestyle.sensitiveMembers;
      if (member === "None") {
        return { ...current, lifestyle: { ...current.lifestyle, sensitiveMembers: ["None"] } };
      }

      const withoutNone = currentMembers.filter((item) => item !== "None");
      const nextMembers = withoutNone.includes(member)
        ? withoutNone.filter((item) => item !== member)
        : [...withoutNone, member];

      return {
        ...current,
        lifestyle: {
          ...current.lifestyle,
          sensitiveMembers: nextMembers.length ? nextMembers : ["None"],
        },
      };
    });
  };

  const generatePlan = async () => {
    setIsGenerating(true);
    try {
      const result = await getRecommendationPlan(profile);
      setPlan(result.plan);
      setApiResponse(result.response);
      setRecommendationSource(result.source);
      setCompleted({});
    } finally {
      setIsGenerating(false);
    }
  };

  const saveCurrentProfile = async () => {
    setProfileSaveStatus("saving");
    setProfileMessage("");
    try {
      const userId = profileUserId ?? getOrCreateProfileUserId();
      setProfileUserId(userId);
      const payload = createSavedProfilePayload(
        userId,
        profile,
        apiResponse.airQuality.usAqi,
        completed,
        allActions.map((action) => action.id),
      );
      const result = await saveProfile(payload);
      setProfileSaveStatus("saved");
      setProfileMessage(result.message || "Your profile was saved successfully.");
    } catch (error) {
      setProfileSaveStatus("error");
      setProfileMessage(error instanceof Error ? error.message : "Could not save your profile. Please try again.");
    }
  };

  const sharePlan = async () => {
    setShareStatus("idle");
    const text = formatPlan(apiResponse.city, plan);
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: "My SmogShield air plan", text });
        setShareStatus("copied");
        return;
      }
      await navigator.clipboard.writeText(text);
      setShareStatus("copied");
    } catch {
      setShareStatus("error");
    }
  };

  const setActionComplete = (action: RecommendationAction, checked: boolean) => {
    setCompleted((current) => ({ ...current, [action.id]: checked }));
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-background text-foreground" aria-busy={isGenerating}>
      <div className="air-grid" aria-hidden="true" />
      <div className="relative mx-auto max-w-[1480px] px-4 pb-12 sm:px-6 lg:px-9">
        <header className="flex min-h-[78px] items-center justify-between gap-4 border-b border-border/80 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
              <ShieldCheck className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate font-display text-base font-semibold leading-tight sm:text-lg">
                SmogShield <span className="text-primary">AI</span>
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">URBAN AIR QUALITY ASSISTANT</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 rounded-full border border-border bg-card/75 px-3 py-2 text-xs text-muted-foreground">
            <span className="status-dot" aria-hidden="true" />
            <span>WINTER AIR GUIDE</span>
          </div>
        </header>

        <main className="grid items-start gap-6 py-6 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-8 lg:py-8">
          <aside className="glass-panel space-y-6 p-5 sm:p-6 lg:sticky lg:top-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow">YOUR HOUSEHOLD</p>
                <h2 className="mt-2 font-display text-xl font-semibold">Air profile</h2>
              </div>
              <div className="grid size-9 shrink-0 place-items-center rounded-md bg-accent/70 text-primary">
                <Activity className="size-4" aria-hidden="true" />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="city" className="form-label">
                City or location
              </Label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="city"
                  list="city-presets"
                  value={profile.city}
                  onChange={(event) => updateProfile({ city: event.target.value })}
                  placeholder="Enter your city"
                  className="h-11 border-border bg-background/60 pl-9"
                  autoComplete="address-level2"
                />
                <datalist id="city-presets">
                  {CITIES.map((city) => (
                    <option key={city} value={city} />
                  ))}
                </datalist>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {CITIES.map((city) => (
                  <Button
                    key={city}
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-pressed={profile.city === city}
                    onClick={() => updateProfile({ city })}
                    className={`h-7 rounded-full border px-2.5 text-[11px] ${profile.city === city ? "border-primary/40 bg-primary/10 text-primary" : "border-border/80 text-muted-foreground"}`}
                  >
                    {city}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-end justify-between gap-2">
                <Label className="form-label">Winter smog severity</Label>
                <span className="text-[11px] text-muted-foreground">Select AQI band</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {AQI_LEVELS.map((level) => (
                  <Button
                    key={level.id}
                    type="button"
                    variant="outline"
                    aria-pressed={profile.aqiLevel === level.id}
                    onClick={() => updateProfile({ aqiLevel: level.id })}
                    className={`aqi-choice h-auto min-h-[66px] justify-between px-3 py-2 text-left ${profile.aqiLevel === level.id ? "is-selected" : ""}`}
                    data-level={level.id}
                  >
                    <span className="flex flex-col items-start gap-1">
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <span className="aqi-dot" aria-hidden="true" />
                        {level.label}
                      </span>
                      <span className="text-[11px] text-muted-foreground">{level.range}</span>
                    </span>
                    {profile.aqiLevel === level.id ? <Check className="size-4 text-primary" /> : null}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <Label className="form-label">Sensitive family members</Label>
              <div className="grid grid-cols-2 gap-2">
                {SENSITIVE_MEMBERS.map((member) => {
                  const selected = profile.lifestyle.sensitiveMembers.includes(member);
                  return (
                    <Button
                      key={member}
                      type="button"
                      variant="outline"
                      aria-pressed={selected}
                      onClick={() => toggleMember(member)}
                      className={`h-10 justify-between px-3 text-sm ${selected ? "border-primary/40 bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
                    >
                      {member}
                      {selected ? <Check className="size-3.5" /> : null}
                    </Button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <div className="space-y-2">
                <Label htmlFor="commute" className="form-label flex items-center gap-2">
                  <Clock3 className="size-3.5 text-primary" aria-hidden="true" />
                  Daily outdoor commute
                </Label>
                <Select
                  value={profile.lifestyle.dailyOutdoorCommute}
                  onValueChange={(dailyOutdoorCommute) => {
                    if (
                      dailyOutdoorCommute === "Under 15 min" ||
                      dailyOutdoorCommute === "15–30 min" ||
                      dailyOutdoorCommute === "30–60 min" ||
                      dailyOutdoorCommute === "Over 60 min"
                    ) {
                      updateLifestyle({ dailyOutdoorCommute });
                    }
                  }}
                >
                  <SelectTrigger id="commute" className="h-11 border-border bg-background/60">
                    <SelectValue placeholder="Choose commute time" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Under 15 min">Under 15 min</SelectItem>
                    <SelectItem value="15–30 min">15–30 min</SelectItem>
                    <SelectItem value="30–60 min">30–60 min</SelectItem>
                    <SelectItem value="Over 60 min">Over 60 min</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="ventilation" className="form-label flex items-center gap-2">
                  <Wind className="size-3.5 text-primary" aria-hidden="true" />
                  Home ventilation
                </Label>
                <Select
                  value={profile.lifestyle.ventilationType}
                  onValueChange={(ventilationType) => {
                    if (
                      ventilationType === "Natural windows" ||
                      ventilationType === "Exhaust fan" ||
                      ventilationType === "Mixed" ||
                      ventilationType === "Sealed or AC"
                    ) {
                      updateLifestyle({ ventilationType });
                    }
                  }}
                >
                  <SelectTrigger id="ventilation" className="h-11 border-border bg-background/60">
                    <SelectValue placeholder="Choose ventilation" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Natural windows">Natural windows</SelectItem>
                    <SelectItem value="Exhaust fan">Exhaust fan</SelectItem>
                    <SelectItem value="Mixed">Mixed</SelectItem>
                    <SelectItem value="Sealed or AC">Sealed or AC</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Button
                type="button"
                onClick={generatePlan}
                disabled={isGenerating}
                className="h-12 w-full justify-center gap-2 rounded-md font-semibold"
              >
                <Sparkles className="size-4" aria-hidden="true" />
                {isGenerating ? "Fetching live AQI…" : "Build my air plan"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={saveCurrentProfile}
                disabled={profileSaveStatus === "saving"}
                className="h-10 w-full justify-center gap-2 border-border bg-background/50"
              >
                {profileSaveStatus === "saving" ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : profileSaveStatus === "saved" ? (
                  <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
                ) : (
                  <Check className="size-4" aria-hidden="true" />
                )}
                {profileSaveStatus === "saving"
                  ? "Saving profile…"
                  : profileSaveStatus === "saved"
                    ? "Profile saved"
                    : "Save profile"}
              </Button>
              <p
                className={`min-h-4 text-center text-[11px] leading-4 ${profileSaveStatus === "error" || profileLoadStatus === "error" ? "text-destructive" : "text-muted-foreground"}`}
                role="status"
                aria-live="polite"
              >
                {profileMessage || (profileLoadStatus === "loading" ? "Checking for a saved profile…" : "Tailored to your household and daily routine")}
              </p>
            </div>
          </aside>

          <div className="min-w-0 space-y-6">
            {isGenerating ? (
              <div
                className="flex min-h-12 items-center gap-3 border-y border-primary/25 bg-primary/5 px-4 py-3 text-sm text-foreground"
                role="status"
                aria-live="polite"
              >
                <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
                <span>Waking up air quality engine &amp; fetching live AQI...</span>
              </div>
            ) : null}
            <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_270px] xl:items-center">
              <div className="py-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="eyebrow">PERSONAL AIR PLAN</span>
                </div>
                <h1 className="mt-4 max-w-2xl font-display text-3xl font-semibold leading-tight sm:text-4xl">
                  Make room for a <span className="text-primary">breath of better.</span>
                </h1>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
                  A practical winter air plan for <span className="text-foreground">{profile.city || "your city"}</span> — shaped around the people and routines at home.
                </p>
                <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-2"><House className="size-3.5 text-primary" /> Indoor protection</span>
                  <span className="inline-flex items-center gap-2"><HeartPulse className="size-3.5 text-primary" /> Family-aware</span>
                  <span className="inline-flex items-center gap-2"><Leaf className="size-3.5 text-primary" /> Lower-emission</span>
                </div>
              </div>

              <div className="glass-panel flex min-h-[230px] flex-col justify-between gap-4 p-5 sm:p-6 xl:min-h-[250px]">
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="eyebrow">AIR QUALITY</p>
                    <p className="mt-2 break-words font-display text-lg font-semibold leading-tight">
                      {apiResponse.city}
                    </p>
                    <p className={`mt-1 text-sm font-semibold text-aqi-${responseAqiLevel}`}>
                      {apiResponse.aqiSeverity}
                    </p>
                  </div>
                  <div className="air-meter shrink-0" data-level={responseAqiLevel}>
                    <svg viewBox="0 0 112 112" role="img" aria-label={`${apiResponse.aqiSeverity} AQI severity`}>
                      <circle className="air-meter-track" cx="56" cy="56" r="45" />
                      <circle
                        className="air-meter-progress"
                        cx="56"
                        cy="56"
                        r="45"
                        strokeDasharray={CIRCUMFERENCE}
                        strokeDashoffset={ringOffset}
                      />
                    </svg>
                    <div className="air-meter-center">
                      <CloudFog className="size-5" aria-hidden="true" />
                      <span>SEVERITY</span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
                  <dl className="grid min-w-0 flex-1 grid-cols-3 gap-2">
                    <div className="min-w-0">
                      <dt className="text-[10px] font-semibold uppercase text-muted-foreground">US AQI</dt>
                      <dd className="mt-1 break-words font-display text-base font-semibold sm:text-lg">
                        {apiResponse.airQuality.usAqi ?? "—"}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[10px] font-semibold uppercase text-muted-foreground">PM2.5</dt>
                      <dd className="mt-1 break-words font-display text-base font-semibold sm:text-lg">
                        {apiResponse.airQuality.pm25 ?? "—"}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[10px] font-semibold uppercase text-muted-foreground">PM10</dt>
                      <dd className="mt-1 break-words font-display text-base font-semibold sm:text-lg">
                        {apiResponse.airQuality.pm10 ?? "—"}
                      </dd>
                    </div>
                  </dl>
                  <span className="source-pill">
                    {adviceSource === "Live API" ? (
                      <Sparkles className="size-3" aria-hidden="true" />
                    ) : (
                      <Activity className="size-3" aria-hidden="true" />
                    )}
                    {adviceSource}
                  </span>
                </div>
              </div>
            </section>

            <section className="glass-panel p-5 sm:p-7" aria-labelledby="plan-heading">
              <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                  <p className="eyebrow">YOUR NEXT SMALL STEPS</p>
                    <span className="source-pill">
                      {adviceSource === "Live API" ? (
                        <Sparkles className="size-3" aria-hidden="true" />
                      ) : (
                        <Activity className="size-3" aria-hidden="true" />
                      )}
                      {adviceSource}
                    </span>
                  </div>
                  <h2 id="plan-heading" className="mt-2 font-display text-xl font-semibold sm:text-2xl">
                    Your plan for today
                  </h2>
                  <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">{plan.summary}</p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={sharePlan}
                  className="h-10 shrink-0 gap-2 self-start border-border bg-background/50 px-3"
                  aria-label="Copy or share your air plan"
                >
                  {shareStatus === "copied" ? <CheckCircle2 className="size-4 text-primary" /> : <Copy className="size-4" />}
                  <span>{shareStatus === "copied" ? "Plan ready" : "Copy / share"}</span>
                </Button>
              </div>

              <div className="grid gap-3 py-5 sm:grid-cols-[minmax(0,1fr)_180px] sm:items-center">
                <div>
                  <div className="mb-2 flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-foreground">Daily checklist</span>
                    <span className="text-muted-foreground">{doneCount} of {allActions.length} complete</span>
                  </div>
                  <Progress value={progress} aria-label="Daily checklist progress" className="h-2 bg-muted" />
                </div>
                <p className="text-xs leading-5 text-muted-foreground sm:text-right">
                  {doneCount === allActions.length && allActions.length > 0
                    ? "A thoughtful day, one step at a time."
                    : "Every small step helps protect your home."}
                </p>
              </div>

              <Tabs
                value={activeSection}
                onValueChange={(value) => {
                  if (value === "indoor" || value === "routine" || value === "alternatives") {
                    setActiveSection(value);
                  }
                }}
              >
                <TabsList className="grid h-auto w-full grid-cols-3 rounded-md border border-border/80 bg-muted/45 p-1">
                  {(Object.keys(SECTION_META) as RecommendationSection[]).map((section) => {
                    const Icon = SECTION_META[section].icon;
                    return (
                      <TabsTrigger
                        key={section}
                        value={section}
                        className="min-h-11 gap-1.5 rounded-sm px-1.5 text-[11px] sm:gap-2 sm:px-3 sm:text-sm"
                      >
                        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>{SECTION_META[section].label}</span>
                      </TabsTrigger>
                    );
                  })}
                </TabsList>

                {(Object.keys(SECTION_META) as RecommendationSection[]).map((section) => {
                  const meta = SECTION_META[section];
                  const Icon = meta.icon;
                  return (
                    <TabsContent key={section} value={section} className="mt-5">
                      <div className="mb-2 flex items-start gap-3">
                        <div className="grid size-9 shrink-0 place-items-center rounded-md bg-accent/70 text-primary">
                          <Icon className="size-4" aria-hidden="true" />
                        </div>
                        <div>
                          <h3 className="font-display text-base font-semibold">{meta.title}</h3>
                          <p className="mt-1 text-xs leading-5 text-muted-foreground">{meta.description}</p>
                        </div>
                      </div>
                      <div className="mt-3 divide-y divide-border/80">
                        {plan[section].map((action, index) => (
                          <RecommendationRow
                            key={action.id}
                            action={action}
                            index={index}
                            checked={Boolean(completed[action.id])}
                            onCheckedChange={(checked) => setActionComplete(action, checked)}
                          />
                        ))}
                      </div>
                    </TabsContent>
                  );
                })}
              </Tabs>
            </section>

            <div className="flex flex-col gap-3 border-t border-border/70 pt-4 text-xs leading-5 text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-start gap-2">
                <Sun className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                Guidance only — use local AQI alerts and follow your clinician’s advice for health concerns.
              </p>
              <a
                className="inline-flex shrink-0 items-center gap-1 text-foreground transition-colors hover:text-primary"
                href="https://cpcb.nic.in/"
                target="_blank"
                rel="noreferrer"
              >
                India air-quality resources <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

function RecommendationRow({
  action,
  index,
  checked,
  onCheckedChange,
}: {
  action: RecommendationAction;
  index: number;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <article className="recommendation-row flex gap-3 px-2 py-4 sm:gap-4">
      <Checkbox
        id={action.id}
        checked={checked}
        onCheckedChange={(value) => onCheckedChange(value === true)}
        aria-label={`Mark ${action.title} as complete`}
        className="mt-0.5 size-[18px]"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <span className="mt-0.5 font-mono text-[10px] text-primary/80">0{index + 1}</span>
          <Label
            htmlFor={action.id}
            className={`cursor-pointer text-sm font-semibold leading-5 ${checked ? "text-muted-foreground line-through" : "text-foreground"}`}
          >
            {action.title}
          </Label>
        </div>
        <p className="ml-7 mt-1.5 text-xs leading-5 text-muted-foreground sm:text-sm sm:leading-6">
          {action.detail}
        </p>
        <div className="ml-7 mt-2 inline-flex max-w-full items-start gap-1.5 rounded-sm bg-accent/45 px-2 py-1 text-[11px] leading-4 text-accent-foreground">
          <Droplets className="mt-0.5 size-3 shrink-0 text-primary" aria-hidden="true" />
          <span>{action.impact}</span>
        </div>
      </div>
    </article>
  );
}

function formatPlan(city: string, plan: RecommendationPlan) {
  const sections: [string, RecommendationAction[]][] = [
    ["Indoor air hacks", plan.indoor],
    ["Low-emission daily routine", plan.routine],
    ["Sustainable alternatives", plan.alternatives],
  ];
  return [
    `SmogShield AI air plan · ${city || "Your city"}`,
    plan.summary,
    ...sections.flatMap(([title, actions]) => [
      `\n${title}`,
      ...actions.map((action) => `• ${action.title}: ${action.detail}`),
    ]),
  ].join("\n");
}
