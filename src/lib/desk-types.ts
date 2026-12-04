export type Profile = {
  id: number;
  name: string;
  title: string;
  tagline: string;
  bio: string;
  location: string;
  email: string;
  availability: string;
  yearsExperience: number;
  specialties: string[];
  principles: string[];
  updatedAt: string;
};

export type Skill = {
  id: number;
  slug: string;
  name: string;
  category: string;
  summary: string;
  description: string;
  primitives: string[];
  status: string;
  href: string;
  sortOrder: number;
};

export type ClientRecord = {
  id: number;
  name: string;
  sector: string;
  stage: string;
  intentStatus: string;
  website: string | null;
  notes: string | null;
  createdAt: string;
};

export type ProjectRecord = {
  id: number;
  clientId: number;
  name: string;
  kind: string;
  status: string;
  chain: string;
  sourceUrl: string | null;
  notes: string | null;
  createdAt: string;
};

export type ContractRecord = {
  id: number;
  projectId: number | null;
  name: string;
  address: string;
  chainId: number;
  chainName: string;
  abiJson: string;
  createdAt: string;
};

export type BuildRecord = {
  id: number;
  projectId: number | null;
  contractId: number | null;
  name: string;
  engine: string;
  modalType: string;
  selectedFns: string[];
  scriptJs: string;
  htmlDoc: string;
  configJson: Record<string, unknown>;
  createdAt: string;
};

export type CloneRecord = {
  id: number;
  projectId: number | null;
  clientId: number | null;
  sourceUrl: string | null;
  sourceHtml: string;
  patchedHtml: string;
  addressMap: Record<string, string>;
  injectedBuildId: number | null;
  status: string;
  notes: string | null;
  createdAt: string;
  hits?: { address: string; count: number }[];
  summary?: {
    title: string;
    replacements: { from: string; to: string; hits: number }[];
  };
};

export type ReviewRecord = {
  id: number;
  cloneJobId: number | null;
  buildId: number | null;
  projectId: number | null;
  title: string;
  summary: string;
  status: string;
  reviewNotes: string | null;
  createdAt: string;
  reviewedAt: string | null;
};

export type ActivityRecord = {
  id: number;
  kind: string;
  title: string;
  detail: string | null;
  refType: string | null;
  refId: number | null;
  createdAt: string;
};

export type DeskPayload = {
  profile: Profile;
  skills: Skill[];
  clients: ClientRecord[];
  projects: ProjectRecord[];
  contracts: ContractRecord[];
  builds: BuildRecord[];
  clones: CloneRecord[];
  reviews: ReviewRecord[];
  activity: ActivityRecord[];
  stats: {
    clients: number;
    projects: number;
    builds: number;
    clones: number;
    reviews: number;
    awaiting: number;
  };
};

export type ParsedFn = {
  name: string;
  signature: string;
  stateMutability: string;
  kind: "read" | "write" | "payable";
  inputs: { name?: string; type: string }[];
  outputs: { name?: string; type: string }[];
  suggestedModal: string;
  suggestedEngine: string;
};

export type ChatMessage = {
  id: number;
  conversationId: number;
  role: string;
  content: string;
  buttons: { id: string; label: string; action: string; payload?: Record<string, string | number | boolean | null> }[] | null;
  createdAt: string;
};

export async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || "Request failed.");
  }
  return data;
}

export function formatWhen(value: string | Date) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function downloadText(filename: string, content: string, type = "text/plain") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function previewHtml(htmlDoc: string, scriptJs: string) {
  return htmlDoc.replace('<script src="./script.js"></script>', `<script>\n${scriptJs}\n</script>`);
}
