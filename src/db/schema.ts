import {
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export type JsonMap = Record<string, string>;
export type JsonValue = Record<string, unknown>;

export type InlineButton = {
  id: string;
  label: string;
  action: string;
  payload?: Record<string, string | number | boolean | null>;
};

export const profiles = pgTable("profiles", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  title: text("title").notNull(),
  tagline: text("tagline").notNull(),
  bio: text("bio").notNull(),
  location: text("location").notNull(),
  email: text("email").notNull(),
  availability: text("availability").notNull(),
  yearsExperience: integer("years_experience").notNull(),
  specialties: jsonb("specialties").$type<string[]>().notNull(),
  principles: jsonb("principles").$type<string[]>().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const skills = pgTable("skills", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  summary: text("summary").notNull(),
  description: text("description").notNull(),
  primitives: jsonb("primitives").$type<string[]>().notNull(),
  status: text("status").notNull(),
  href: text("href").notNull(),
  sortOrder: integer("sort_order").notNull(),
});

export const clients = pgTable("clients", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  sector: text("sector").notNull(),
  stage: text("stage").notNull(),
  intentStatus: text("intent_status").notNull().default("confirmed"),
  website: text("website"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  clientId: integer("client_id").notNull(),
  name: text("name").notNull(),
  kind: text("kind").notNull(),
  status: text("status").notNull(),
  chain: text("chain").notNull(),
  sourceUrl: text("source_url"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const contracts = pgTable("contracts", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id"),
  name: text("name").notNull(),
  address: text("address").notNull(),
  chainId: integer("chain_id").notNull(),
  chainName: text("chain_name").notNull(),
  abiJson: text("abi_json").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const builds = pgTable("builds", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id"),
  contractId: integer("contract_id"),
  name: text("name").notNull(),
  engine: text("engine").notNull(),
  modalType: text("modal_type").notNull(),
  selectedFns: jsonb("selected_fns").$type<string[]>().notNull(),
  scriptJs: text("script_js").notNull(),
  htmlDoc: text("html_doc").notNull(),
  configJson: jsonb("config_json").$type<JsonValue>().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const conversations = pgTable("conversations", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  projectId: integer("project_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  conversationId: integer("conversation_id").notNull(),
  role: text("role").notNull(),
  content: text("content").notNull(),
  buttons: jsonb("buttons").$type<InlineButton[] | null>(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const cloneJobs = pgTable("clone_jobs", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id"),
  clientId: integer("client_id"),
  sourceUrl: text("source_url"),
  sourceHtml: text("source_html").notNull(),
  patchedHtml: text("patched_html").notNull(),
  addressMap: jsonb("address_map").$type<JsonMap>().notNull(),
  injectedBuildId: integer("injected_build_id"),
  status: text("status").notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const reviewPackages = pgTable("review_packages", {
  id: serial("id").primaryKey(),
  cloneJobId: integer("clone_job_id"),
  buildId: integer("build_id"),
  projectId: integer("project_id"),
  title: text("title").notNull(),
  summary: text("summary").notNull(),
  status: text("status").notNull(),
  reviewNotes: text("review_notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  reviewedAt: timestamp("reviewed_at"),
});

export const redeployJobs = pgTable("redeploy_jobs", {
  id: serial("id").primaryKey(),
  reviewId: integer("review_id").notNull(),
  status: text("status").notNull(),
  destination: text("destination"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const activityLogs = pgTable("activity_logs", {
  id: serial("id").primaryKey(),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  detail: text("detail"),
  refType: text("ref_type"),
  refId: integer("ref_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const runtimeEvents = pgTable("runtime_events", {
  id: serial("id").primaryKey(),
  buildId: integer("build_id"),
  eventType: text("event_type").notNull(),
  payload: jsonb("payload").$type<JsonValue>().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
