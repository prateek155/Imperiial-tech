CREATE TYPE "public"."plot_status" AS ENUM('AVAILABLE', 'RESERVED', 'PENDING_APPROVAL', 'OCCUPIED', 'INACTIVE');--> statement-breakpoint
CREATE TYPE "public"."startup_application_status" AS ENUM('PENDING', 'INFO_REQUESTED', 'APPROVED', 'REJECTED', 'SUSPENDED');--> statement-breakpoint
CREATE TYPE "public"."startup_owner_status" AS ENUM('ACTIVE', 'SUSPENDED');--> statement-breakpoint
CREATE TABLE "city_building_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" varchar(80) NOT NULL,
	"name" varchar(160) NOT NULL,
	"category" varchar(80) DEFAULT 'Commercial' NOT NULL,
	"width" double precision DEFAULT 8 NOT NULL,
	"depth" double precision DEFAULT 8 NOT NULL,
	"height" double precision DEFAULT 12 NOT NULL,
	"floors" integer DEFAULT 5 NOT NULL,
	"default_color" varchar(32) DEFAULT '#3ca8e6' NOT NULL,
	"facade_config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"model_media_id" uuid,
	"preview_media_id" uuid,
	"is_system" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "city_building_templates_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "city_buildings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plot_id" uuid NOT NULL,
	"startup_id" uuid,
	"template_id" uuid NOT NULL,
	"nameboard_text" varchar(180) DEFAULT '' NOT NULL,
	"custom_color" varchar(32),
	"logo_media_id" uuid,
	"custom_config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "city_districts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(120) NOT NULL,
	"name" varchar(160) NOT NULL,
	"industry" varchar(120) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"symbol" varchar(12) DEFAULT '01' NOT NULL,
	"accent" varchar(32) DEFAULT 'blue' NOT NULL,
	"color" varchar(32) DEFAULT '#3ca8e6' NOT NULL,
	"image_media_id" uuid,
	"center_x" double precision DEFAULT 0 NOT NULL,
	"center_z" double precision DEFAULT 0 NOT NULL,
	"width" double precision DEFAULT 38 NOT NULL,
	"depth" double precision DEFAULT 34 NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "city_districts_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "city_plot_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plot_id" uuid NOT NULL,
	"startup_id" uuid,
	"building_id" uuid,
	"action" varchar(64) NOT NULL,
	"previous_status" varchar(32),
	"next_status" varchar(32),
	"notes" text DEFAULT '' NOT NULL,
	"actor_admin_id" uuid,
	"actor_owner_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "city_plots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plot_number" varchar(64) NOT NULL,
	"district_id" uuid NOT NULL,
	"road_id" uuid,
	"pos_x" double precision DEFAULT 0 NOT NULL,
	"pos_z" double precision DEFAULT 0 NOT NULL,
	"width" double precision DEFAULT 12 NOT NULL,
	"depth" double precision DEFAULT 12 NOT NULL,
	"area" double precision DEFAULT 144 NOT NULL,
	"rotation" double precision DEFAULT 0 NOT NULL,
	"status" "plot_status" DEFAULT 'AVAILABLE' NOT NULL,
	"assigned_startup_id" uuid,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "city_plots_plot_number_unique" UNIQUE("plot_number")
);
--> statement-breakpoint
CREATE TABLE "city_roads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(140) NOT NULL,
	"name" varchar(160) NOT NULL,
	"display_name" varchar(160) NOT NULL,
	"district_id" uuid,
	"road_type" varchar(32) DEFAULT 'avenue' NOT NULL,
	"pos_x" double precision DEFAULT 0 NOT NULL,
	"pos_z" double precision DEFAULT 0 NOT NULL,
	"width" double precision DEFAULT 6 NOT NULL,
	"length" double precision DEFAULT 40 NOT NULL,
	"rotation" double precision DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "city_roads_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "startup_owner_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "startup_owner_sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "startup_owners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firebase_uid" varchar(128) NOT NULL,
	"email" varchar(320) NOT NULL,
	"display_name" varchar(160),
	"company_role" varchar(120) DEFAULT 'Founder' NOT NULL,
	"status" "startup_owner_status" DEFAULT 'ACTIVE' NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "startup_owners_firebase_uid_unique" UNIQUE("firebase_uid"),
	CONSTRAINT "startup_owners_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "startups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"slug" varchar(180) NOT NULL,
	"name" varchar(180) NOT NULL,
	"tagline" varchar(280) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"industry" varchar(120) NOT NULL,
	"founded_year" integer,
	"founder_info" text DEFAULT '' NOT NULL,
	"team_info" text DEFAULT '' NOT NULL,
	"products_services" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"website_url" varchar(1000),
	"social_links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"contact_email" varchar(320) DEFAULT '' NOT NULL,
	"logo_media_id" uuid,
	"cover_media_id" uuid,
	"application_status" "startup_application_status" DEFAULT 'PENDING' NOT NULL,
	"review_notes" text DEFAULT '' NOT NULL,
	"requested_district_slug" varchar(120),
	"requested_plot_notes" text DEFAULT '' NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"published_at" timestamp with time zone,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "startups_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "category" varchar(64) DEFAULT 'website' NOT NULL;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "width" integer;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "height" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "tagline" varchar(240) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "gallery_media_ids" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "featured" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "features" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "featured" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "city_building_templates" ADD CONSTRAINT "city_building_templates_model_media_id_media_assets_id_fk" FOREIGN KEY ("model_media_id") REFERENCES "public"."media_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_building_templates" ADD CONSTRAINT "city_building_templates_preview_media_id_media_assets_id_fk" FOREIGN KEY ("preview_media_id") REFERENCES "public"."media_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_building_templates" ADD CONSTRAINT "city_building_templates_created_by_admin_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_building_templates" ADD CONSTRAINT "city_building_templates_updated_by_admin_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_buildings" ADD CONSTRAINT "city_buildings_plot_id_city_plots_id_fk" FOREIGN KEY ("plot_id") REFERENCES "public"."city_plots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_buildings" ADD CONSTRAINT "city_buildings_startup_id_startups_id_fk" FOREIGN KEY ("startup_id") REFERENCES "public"."startups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_buildings" ADD CONSTRAINT "city_buildings_template_id_city_building_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."city_building_templates"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_buildings" ADD CONSTRAINT "city_buildings_logo_media_id_media_assets_id_fk" FOREIGN KEY ("logo_media_id") REFERENCES "public"."media_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_buildings" ADD CONSTRAINT "city_buildings_created_by_admin_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_buildings" ADD CONSTRAINT "city_buildings_updated_by_admin_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_districts" ADD CONSTRAINT "city_districts_image_media_id_media_assets_id_fk" FOREIGN KEY ("image_media_id") REFERENCES "public"."media_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_districts" ADD CONSTRAINT "city_districts_created_by_admin_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_districts" ADD CONSTRAINT "city_districts_updated_by_admin_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_plot_history" ADD CONSTRAINT "city_plot_history_plot_id_city_plots_id_fk" FOREIGN KEY ("plot_id") REFERENCES "public"."city_plots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_plot_history" ADD CONSTRAINT "city_plot_history_startup_id_startups_id_fk" FOREIGN KEY ("startup_id") REFERENCES "public"."startups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_plot_history" ADD CONSTRAINT "city_plot_history_building_id_city_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "public"."city_buildings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_plot_history" ADD CONSTRAINT "city_plot_history_actor_admin_id_admin_users_id_fk" FOREIGN KEY ("actor_admin_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_plot_history" ADD CONSTRAINT "city_plot_history_actor_owner_id_startup_owners_id_fk" FOREIGN KEY ("actor_owner_id") REFERENCES "public"."startup_owners"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_plots" ADD CONSTRAINT "city_plots_district_id_city_districts_id_fk" FOREIGN KEY ("district_id") REFERENCES "public"."city_districts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_plots" ADD CONSTRAINT "city_plots_road_id_city_roads_id_fk" FOREIGN KEY ("road_id") REFERENCES "public"."city_roads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_plots" ADD CONSTRAINT "city_plots_assigned_startup_id_startups_id_fk" FOREIGN KEY ("assigned_startup_id") REFERENCES "public"."startups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_plots" ADD CONSTRAINT "city_plots_created_by_admin_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_plots" ADD CONSTRAINT "city_plots_updated_by_admin_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_roads" ADD CONSTRAINT "city_roads_district_id_city_districts_id_fk" FOREIGN KEY ("district_id") REFERENCES "public"."city_districts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_roads" ADD CONSTRAINT "city_roads_created_by_admin_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "city_roads" ADD CONSTRAINT "city_roads_updated_by_admin_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "startup_owner_sessions" ADD CONSTRAINT "startup_owner_sessions_owner_id_startup_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."startup_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "startups" ADD CONSTRAINT "startups_owner_id_startup_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."startup_owners"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "startups" ADD CONSTRAINT "startups_logo_media_id_media_assets_id_fk" FOREIGN KEY ("logo_media_id") REFERENCES "public"."media_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "startups" ADD CONSTRAINT "startups_cover_media_id_media_assets_id_fk" FOREIGN KEY ("cover_media_id") REFERENCES "public"."media_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "startups" ADD CONSTRAINT "startups_reviewed_by_admin_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "city_building_templates_active_idx" ON "city_building_templates" USING btree ("is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "city_buildings_active_plot_idx" ON "city_buildings" USING btree ("plot_id") WHERE "city_buildings"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "city_buildings_startup_idx" ON "city_buildings" USING btree ("startup_id");--> statement-breakpoint
CREATE INDEX "city_buildings_published_idx" ON "city_buildings" USING btree ("is_published");--> statement-breakpoint
CREATE INDEX "city_districts_active_pos_idx" ON "city_districts" USING btree ("is_active","position");--> statement-breakpoint
CREATE INDEX "city_plot_history_plot_created_idx" ON "city_plot_history" USING btree ("plot_id","created_at");--> statement-breakpoint
CREATE INDEX "city_plot_history_startup_idx" ON "city_plot_history" USING btree ("startup_id");--> statement-breakpoint
CREATE INDEX "city_plots_district_status_idx" ON "city_plots" USING btree ("district_id","status");--> statement-breakpoint
CREATE INDEX "city_plots_road_idx" ON "city_plots" USING btree ("road_id");--> statement-breakpoint
CREATE UNIQUE INDEX "city_plots_active_startup_idx" ON "city_plots" USING btree ("assigned_startup_id") WHERE "city_plots"."assigned_startup_id" IS NOT NULL AND "city_plots"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "city_roads_district_idx" ON "city_roads" USING btree ("district_id");--> statement-breakpoint
CREATE INDEX "city_roads_active_pos_idx" ON "city_roads" USING btree ("is_active","position");--> statement-breakpoint
CREATE INDEX "startup_owner_sessions_owner_idx" ON "startup_owner_sessions" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "startup_owner_sessions_expiry_idx" ON "startup_owner_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "startup_owners_status_idx" ON "startup_owners" USING btree ("status");--> statement-breakpoint
CREATE INDEX "startups_owner_idx" ON "startups" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "startups_status_published_idx" ON "startups" USING btree ("application_status","is_published");--> statement-breakpoint
CREATE INDEX "startups_industry_idx" ON "startups" USING btree ("industry");