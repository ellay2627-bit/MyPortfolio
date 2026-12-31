export type CapabilityKey = string;

export type ArchiveCategory = 'all' | (string & {});

export type VisualTemplateSlug =
  | 'ai-assistant'
  | 'reading-platform'
  | 'data-viz'
  | 'teaching-tool'
  | 'shangyue-saas';

export type RichContentBlock =
  | {
      id: string;
      type: 'heading';
      kicker?: string;
      text: string;
    }
  | {
      id: string;
      type: 'paragraph';
      text: string;
    }
  | {
      id: string;
      type: 'image';
      src: string;
      caption?: string;
    }
  | {
      id: string;
      type: 'image_pair';
      /** Legacy 2-image fields kept for 100% backward compatibility with existing JSON */
      leftSrc: string;
      leftCaption?: string;
      rightSrc: string;
      rightCaption?: string;
      /** Justified equal-height multi-image row preset (2 / 3 / 4 images) */
      columns?: 2 | 3 | 4;
      items?: {
        id: string;
        src: string;
        caption?: string;
      }[];
    }
  | {
      id: string;
      type: 'before_after';
      beforeSrc: string;
      afterSrc: string;
      beforeLabel?: string;
      afterLabel?: string;
      caption?: string;
      aspectRatio?: 'auto' | '16/9' | '4/3' | '3/1';
    }
  | {
      id: string;
      type: 'media_text';
      layout: 'image-left' | 'image-right';
      src: string;
      title: string;
      text: string;
    }
  | {
      id: string;
      type: 'video';
      url: string;
      title?: string;
      caption?: string;
    }
  | {
      id: string;
      type: 'quote';
      text: string;
      source?: string;
      sourceUrl?: string;
    }
  | {
      id: string;
      type: 'key_cards';
      kicker?: string;
      heading?: string;
      columns?: 2 | 3;
      cards: {
        index: string;
        title: string;
        description: string;
      }[];
    }
  | {
      id: string;
      type: 'flipbook';
      title?: string;
      caption?: string;
      pageAspect?: 'auto' | '4/3' | '3/4' | '1/1';
      pages: {
        src: string;
        label?: string;
      }[];
    }
  | {
      id: string;
      type: 'device_preview';
      device: 'phone' | 'desktop';
      src: string;
      title?: string;
      caption?: string;
      screenLabel?: string;
      linkUrl?: string;
      linkLabel?: string;
    }
  | {
      id: string;
      type: 'ppt_stage';
      title?: string;
      caption?: string;
      aspectRatio?: 'auto' | '16/9' | '4/3';
      slides: {
        src: string;
        caption?: string;
      }[];
    }
  | {
      id: string;
      type: 'live_preview';
      title?: string;
      caption?: string;
      url: string;
      defaultMode?: 'desktop' | 'phone';
      allowModeSwitch?: boolean;
      showUrlBar?: boolean;
      desktopHeight?: number;
    }
  | {
      id: string;
      type: 'links';
      kicker?: string;
      heading?: string;
      items: {
        label: string;
        url: string;
        source?: string;
        note?: string;
      }[];
    };

export interface CaseStudyMeta {
  project: string;
  industry: string;
  year: string;
  role: string;
  platform: string;
  deliverables: string;
}

export interface CaseStudyMetric {
  value: string;
  label: string;
  note: string;
}

export interface CaseStudyProcessStep {
  step: string;
  title: string;
  description: string;
}

export interface CaseStudyScreen {
  title: string;
  caption: string;
  image?: string;
  variant: 'primary' | 'detail' | 'system';
}

export interface WorkEntry {
  id: string;
  /** Numeric route suffix, e.g. "01", "02", ..., "20" */
  code: string;
  /** Optional legacy slug for backward-compatible links */
  legacySlug?: string;
  /** Fallback visual mockup template key */
  visualSlug?: VisualTemplateSlug;
  /** Whether visible on frontend (true = 上架, false = 下架) */
  published: boolean;
  title: string;
  summary: string;
  /** Primary category (kept in sync with categories[0] for legacy compatibility) */
  category: string;
  /** Multi-select categories */
  categories?: string[];
  client: string;
  year: string;
  roleTag: string;
  capabilities: CapabilityKey[];
  /** 1:1 square cover for archive hover preview & square/4:3 cards */
  coverSquare: string;
  /** 3:1 ultra-wide hero banner for case detail top image */
  coverBanner: string;
  coverAlt: string;
  bilibiliUrl: string;
  bilibiliLabel: string;
  externalLinks?: { label: string; url: string }[];
  meta: CaseStudyMeta;
  backgroundAndProblem: {
    summary: string;
    painPoints: string[];
    constraints: string[];
  };
  roleAndResponsibility: {
    leadRole: string;
    collaborators: string;
    decisionBoundary: string;
  };
  designProcess: {
    steps: CaseStudyProcessStep[];
    rejectedComparison: {
      rejectedTitle: string;
      rejectedReason: string;
      finalTitle: string;
      finalReason: string;
      beforeImage?: string;
      afterImage?: string;
    };
  };
  solutionScreens: CaseStudyScreen[];
  contentBlocks: RichContentBlock[];
  outcomes: CaseStudyMetric[];
  feedbackQuote: {
    text: string;
    source: string;
  };
}

export interface AboutPillar {
  id: string;
  tag: string;
  headline: string;
  summary: string;
  proofBadge: string;
  proofDetail: string;
}

export interface TimelineEntry {
  period: string;
  company: string;
  industry: string;
  role: string;
  outcome: string;
}

export interface MilestoneHighlight {
  year: string;
  tag: string;
  title: string;
  metric: string;
  detail: string;
}

export interface AbilityRadarItem {
  label: string;
  level: number;
  featured?: boolean;
  tags: string[];
}

export interface HonorEntry {
  id: string;
  prefix: string;
  year: string;
  award: string;
  shortSubtitle: string;
  context: string;
}

export interface AiPhilosophyBeat {
  id: string;
  index: string;
  tag: string;
  shapeLabel: string;
  sentence: string;
}

export interface HomeCopyConfig {
  heroCtaLabel?: string;
  aboutCtaLabel?: string;
  worksHeading?: string;
  worksCtaLabel?: string;
  aiIntroLeft?: string;
  aiIntroRight?: string;
  honorsHeading?: string;
  contactPhoneLabel?: string;
  contactEmailLabel?: string;
  contactWorksCta?: string;
  contactResumeCta?: string;
}

export interface SiteContent {
  version: number;
  profile: {
    brandName: string;
    heroGreeting: string;
    heroSubtitle: string;
    heroRotatingIdentities: string[];
    roleLine: string;
    statusLine: string;
    phone: string;
    email: string;
    feishuPortfolioUrl: string;
    feishuResumeUrl: string;
    githubUrl: string;
    legacySiteUrl: string;
  };
  homeCopy?: HomeCopyConfig;
  taxonomies?: {
    categories: string[];
    capabilities: string[];
  };
  heroConfig?: {
    /** @deprecated Legacy pre-redesign Hero orbital slots kept for backward compatibility */
    orbitalWorkIds: string[];
  };
  selectedWorkConfig: {
    /** Ordered work IDs featured on homepage Selected Work section (supports 5, 6, or any count) */
    workIds: string[];
    /** Optional 3D showcase giant keywords keyed by work ID (supports manual \n line breaks) */
    keywords?: Record<string, string>;
  };
  works: WorkEntry[];
  about: {
    kicker: string;
    headline: string;
    subtitle: string;
    lead: string;
    drawerBio: string;
    portraitImage: string;
    pillars: AboutPillar[];
    milestones: MilestoneHighlight[];
    timeline: TimelineEntry[];
    abilities: AbilityRadarItem[];
  };
  honors: HonorEntry[];
  aiPhilosophy: {
    essayVersion?: number;
    sectionKicker: string;
    sectionSubtitle: string;
    buttonLabel: string;
    buttonHint: string;
    beats: AiPhilosophyBeat[];
    detailPage: {
      indexLabel: string;
      title: string;
      lead: string;
      meta: { label: string; value: string }[];
      pillars: { step: string; title: string; description: string }[];
      workflowContrast: {
        beforeTitle: string;
        beforeNote: string;
        afterTitle: string;
        afterNote: string;
      };
      contentBlocks: RichContentBlock[];
      featuredCases?: {
        title?: string;
        subtitle?: string;
        workCodes: string[];
      };
    };
  };
}
