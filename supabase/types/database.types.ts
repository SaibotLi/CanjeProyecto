export type Json = string | number | boolean | null | {
    [key: string]: Json | undefined;
} | Json[];
export type Database = {
    "private": {
        Tables: {
            "platform_admins": {
                Row: {
                    "created_at": string;
                    "user_id": string;
                };
                Insert: {
                    "created_at"?: string;
                    "user_id": string;
                };
                Update: {
                    "created_at"?: string;
                    "user_id"?: string;
                };
                Relationships: [
                ];
            };
            "reward_attempts": {
                Row: {
                    "attempts": number;
                    "blocked_until": string | null;
                    "business_id": string;
                    "customer_id": string;
                    "window_started": string;
                };
                Insert: {
                    "attempts": number;
                    "blocked_until"?: string | null;
                    "business_id": string;
                    "customer_id": string;
                    "window_started": string;
                };
                Update: {
                    "attempts"?: number;
                    "blocked_until"?: string | null;
                    "business_id"?: string;
                    "customer_id"?: string;
                    "window_started"?: string;
                };
                Relationships: [
                ];
            };
            "reward_decision_keys": {
                Row: {
                    "action": string;
                    "actor_id": string;
                    "business_id": string;
                    "redemption_id": string;
                    "request_id": string;
                };
                Insert: {
                    "action": string;
                    "actor_id": string;
                    "business_id": string;
                    "redemption_id": string;
                    "request_id": string;
                };
                Update: {
                    "action"?: string;
                    "actor_id"?: string;
                    "business_id"?: string;
                    "redemption_id"?: string;
                    "request_id"?: string;
                };
                Relationships: [
                ];
            };
            "reward_refunds": {
                Row: {
                    "created_at": string;
                    "reason": string;
                    "redemption_id": string;
                };
                Insert: {
                    "created_at"?: string;
                    "reason": string;
                    "redemption_id": string;
                };
                Update: {
                    "created_at"?: string;
                    "reason"?: string;
                    "redemption_id"?: string;
                };
                Relationships: [
                ];
            };
            "reward_request_state": {
                Row: {
                    "business_id": string;
                    "closed_at": string | null;
                    "created_at": string;
                    "customer_id": string;
                    "decided_by": string | null;
                    "expires_at": string;
                    "redemption_id": string;
                    "status": string;
                };
                Insert: {
                    "business_id": string;
                    "closed_at"?: string | null;
                    "created_at"?: string;
                    "customer_id": string;
                    "decided_by"?: string | null;
                    "expires_at": string;
                    "redemption_id": string;
                    "status": string;
                };
                Update: {
                    "business_id"?: string;
                    "closed_at"?: string | null;
                    "created_at"?: string;
                    "customer_id"?: string;
                    "decided_by"?: string | null;
                    "expires_at"?: string;
                    "redemption_id"?: string;
                    "status"?: string;
                };
                Relationships: [
                ];
            };
            "reward_spam": {
                Row: {
                    "blocked_until": string;
                    "business_id": string;
                    "created_at": string;
                    "customer_id": string;
                    "id": string;
                    "spam_hour": string;
                };
                Insert: {
                    "blocked_until": string;
                    "business_id": string;
                    "created_at"?: string;
                    "customer_id": string;
                    "id"?: string;
                    "spam_hour": string;
                };
                Update: {
                    "blocked_until"?: string;
                    "business_id"?: string;
                    "created_at"?: string;
                    "customer_id"?: string;
                    "id"?: string;
                    "spam_hour"?: string;
                };
                Relationships: [
                ];
            };
        };
        Views: {
            [_ in never]: never;
        };
        Functions: {
            "achievement_catalog": {
                Args: Record<PropertyKey, never>;
                Returns: {
                    "bonus": number;
                    "goal": number;
                    "has_frame": boolean;
                    "id": string;
                    "metric": string;
                    "recommended": boolean;
                }[];
            };
            "achievement_profile": {
                Args: {
                    "p_business": string;
                };
                Returns: Json;
            };
            "achievement_purchase_times": {
                Args: {
                    "p_business": string;
                    "p_customer": string;
                    "p_timezone": string;
                };
                Returns: {
                    "local_time": string;
                }[];
            };
            "award_manual_achievement": {
                Args: {
                    "p_achievement": string;
                    "p_business": string;
                    "p_customer_code": string;
                };
                Returns: Json;
            };
            "award_ranking_winners": {
                Args: {
                    "p_business": string;
                    "p_period": string;
                };
                Returns: Json;
            };
            "business_metrics": {
                Args: {
                    "p_business": string;
                    "p_days": number;
                };
                Returns: Json;
            };
            "cancel_purchase_claim_qr": {
                Args: {
                    "p_business": string;
                    "p_token_id": string;
                };
                Returns: Json;
            };
            "claim_achievement_bonus": {
                Args: {
                    "p_achievement": string;
                    "p_business": string;
                };
                Returns: Json;
            };
            "claim_purchase_qr": {
                Args: {
                    "p_business": string;
                    "p_token_id": string;
                };
                Returns: Json;
            };
            "claim_reward": {
                Args: {
                    "p_business": string;
                    "p_offer"?: string;
                    "p_request": string;
                };
                Returns: Json;
            };
            "claim_reward_pre_guard": {
                Args: {
                    "p_business": string;
                    "p_offer"?: string;
                    "p_request": string;
                };
                Returns: Json;
            };
            "close_ranking_period": {
                Args: {
                    "p_business": string;
                    "p_expected_key": string;
                    "p_period": string;
                };
                Returns: Json;
            };
            "create_purchase_claim_qr": {
                Args: {
                    "p_business": string;
                    "p_paid_amount": Json;
                    "p_reference"?: string;
                    "p_request_id": string;
                };
                Returns: Json;
            };
            "credit_points": {
                Args: {
                    "business_id": string;
                    "customer_code": string;
                    "paid_amount": Json;
                    "reference": string;
                    "request_id": string;
                };
                Returns: Json;
            };
            "decide_purchase_request": {
                Args: {
                    "p_accept": boolean;
                    "p_business": string;
                    "p_id": string;
                };
                Returns: Json;
            };
            "equip_achievement": {
                Args: {
                    "p_business": string;
                    "p_frame": string;
                    "p_title": string;
                };
                Returns: Json;
            };
            "expire_reward_requests": {
                Args: {
                    "p_business": string;
                };
                Returns: undefined;
            };
            "get_business_ranking": {
                Args: {
                    "p_business": string;
                    "p_period"?: string;
                };
                Returns: Json;
            };
            "get_purchase_claim_status": {
                Args: {
                    "p_business": string;
                    "p_token_id": string;
                };
                Returns: Json;
            };
            "get_purchase_settings": {
                Args: {
                    "p_business": string;
                };
                Returns: Json;
            };
            "is_business_admin": {
                Args: {
                    "target_business_id": string;
                };
                Returns: boolean;
            };
            "is_business_staff": {
                Args: {
                    "target_business_id": string;
                };
                Returns: boolean;
            };
            "is_platform_admin": {
                Args: Record<PropertyKey, never>;
                Returns: boolean;
            };
            "list_admin_rewards": {
                Args: {
                    "p_business": string;
                };
                Returns: Json;
            };
            "list_purchase_requests": {
                Args: {
                    "p_business": string;
                    "p_staff": boolean;
                };
                Returns: Json;
            };
            "list_reward_requests": {
                Args: {
                    "p_before_id"?: string;
                    "p_before_time"?: string;
                    "p_business": string;
                    "p_filter": string;
                    "p_limit"?: number;
                };
                Returns: Json;
            };
            "list_reward_vouchers": {
                Args: {
                    "p_before_id": string;
                    "p_before_time": string;
                    "p_business": string;
                    "p_limit": number;
                };
                Returns: Json;
            };
            "lookup_loyalty_customer": {
                Args: {
                    "business_id": string;
                    "customer_code": string;
                };
                Returns: Json;
            };
            "lookup_reward_voucher": {
                Args: {
                    "p_business": string;
                    "p_voucher": string;
                };
                Returns: Json;
            };
            "lookup_reward_voucher_pre_guard": {
                Args: {
                    "p_business": string;
                    "p_voucher": string;
                };
                Returns: Json;
            };
            "loyalty_history": {
                Args: {
                    "before_id": string;
                    "before_time": string;
                    "business_id": string;
                    "page_size": number;
                };
                Returns: Json;
            };
            "loyalty_operator": {
                Args: {
                    "admin_only": boolean;
                    "lock_rows": boolean;
                    "target_business": string;
                };
                Returns: string;
            };
            "loyalty_receipt": {
                Args: {
                    "entry": Database["public"]['Tables']["point_transactions"]['Row'];
                };
                Returns: Json;
            };
            "my_loyalty": {
                Args: {
                    "before_id": string;
                    "before_time": string;
                    "business_id": string;
                    "page_size": number;
                };
                Returns: Json;
            };
            "my_rewards": {
                Args: {
                    "p_business": string;
                };
                Returns: Json;
            };
            "my_rewards_pre_guard": {
                Args: {
                    "p_business": string;
                };
                Returns: Json;
            };
            "new_customer_code": {
                Args: Record<PropertyKey, never>;
                Returns: string;
            };
            "normalize_customer_code": {
                Args: {
                    "value": string;
                };
                Returns: string;
            };
            "parse_paid_amount": {
                Args: {
                    "value": Json;
                };
                Returns: number;
            };
            "provision_business": {
                Args: {
                    "business_name": string;
                    "business_slug": string;
                    "business_timezone"?: string;
                    "owner_user_id": string;
                    "with_loyalty"?: boolean;
                };
                Returns: string;
            };
            "purchase_token_receipt": {
                Args: {
                    "t": Database["public"]['Tables']["purchase_claim_tokens"]['Row'];
                };
                Returns: Json;
            };
            "ranking_avatar_path": {
                Args: {
                    "p_avatar": string;
                };
                Returns: string;
            };
            "ranking_display_label": {
                Args: {
                    "p_customer_code": string;
                    "p_display_name": string;
                    "p_ranking_hidden": boolean;
                    "p_ranking_nick": string;
                };
                Returns: string;
            };
            "ranking_period_closed": {
                Args: {
                    "p_business": string;
                    "p_key": string;
                    "p_kind": string;
                };
                Returns: boolean;
            };
            "ranking_redemption_rows": {
                Args: {
                    "p_business": string;
                    "p_end": string;
                    "p_start": string;
                    "p_tz": string;
                };
                Returns: {
                    "customer_id": string;
                    "points_used": number;
                    "rank_pos": number;
                    "visits": number;
                }[];
            };
            "ranking_snapshot": {
                Args: {
                    "p_business": string;
                    "p_caller": string;
                    "p_kind": string;
                    "p_offset": number;
                    "p_tz": string;
                };
                Returns: Json;
            };
            "reject_reward_request": {
                Args: {
                    "p_business": string;
                    "p_request": string;
                    "p_voucher": string;
                };
                Returns: Json;
            };
            "require_loyalty_entitlement": {
                Args: {
                    "lock_row": boolean;
                    "target_business": string;
                };
                Returns: undefined;
            };
            "reverse_credit": {
                Args: {
                    "business_id": string;
                    "original_id": string;
                    "reason": string;
                    "request_id": string;
                };
                Returns: Json;
            };
            "reward_balance": {
                Args: {
                    "p_business": string;
                    "p_customer": string;
                };
                Returns: number;
            };
            "reward_queue_lock": {
                Args: {
                    "p_business": string;
                };
                Returns: undefined;
            };
            "reward_receipt": {
                Args: {
                    "p_id": string;
                };
                Returns: Json;
            };
            "reward_user": {
                Args: Record<PropertyKey, never>;
                Returns: string;
            };
            "save_achievement_settings": {
                Args: {
                    "p_business": string;
                    "p_settings": Json;
                };
                Returns: Json;
            };
            "save_purchase_settings": {
                Args: {
                    "p_business": string;
                    "p_enabled": boolean;
                    "p_items": (string)[];
                    "p_table": boolean;
                };
                Returns: Json;
            };
            "save_ranking_settings": {
                Args: {
                    "p_business": string;
                    "p_settings": Json;
                };
                Returns: Json;
            };
            "save_reward_offer": {
                Args: {
                    "p_business": string;
                    "p_offer": Json;
                };
                Returns: Json;
            };
            "submit_purchase_request": {
                Args: {
                    "p_business": string;
                    "p_items": Json;
                    "p_name": string;
                    "p_request": string;
                    "p_table": number;
                };
                Returns: Json;
            };
            "submit_purchase_request_core": {
                Args: {
                    "p_business": string;
                    "p_items": Json;
                    "p_request": string;
                };
                Returns: Json;
            };
            "update_loyalty_rule": {
                Args: {
                    "p_business": string;
                    "p_currency_per_point": Json;
                    "p_points_enabled": boolean;
                };
                Returns: Json;
            };
            "use_reward_voucher": {
                Args: {
                    "p_business": string;
                    "p_reference"?: string;
                    "p_request": string;
                    "p_total"?: Json;
                    "p_voucher": string;
                };
                Returns: Json;
            };
            "use_reward_voucher_pre_guard": {
                Args: {
                    "p_business": string;
                    "p_reference"?: string;
                    "p_request": string;
                    "p_total"?: Json;
                    "p_voucher": string;
                };
                Returns: Json;
            };
        };
        Enums: {
            [_ in never]: never;
        };
        CompositeTypes: {
            [_ in never]: never;
        };
    };
    "public": {
        Tables: {
            "achievement_equipment": {
                Row: {
                    "business_id": string;
                    "frame": string | null;
                    "title": string | null;
                    "user_id": string;
                };
                Insert: {
                    "business_id": string;
                    "frame"?: string | null;
                    "title"?: string | null;
                    "user_id": string;
                };
                Update: {
                    "business_id"?: string;
                    "frame"?: string | null;
                    "title"?: string | null;
                    "user_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "achievement_equipment_business_id_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "achievement_equipment_user_id_fkey";
                        columns: [
                            "user_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "achievement_legacy_frames": {
                Row: {
                    "business_id": string;
                    "frame_id": string;
                    "user_id": string;
                };
                Insert: {
                    "business_id": string;
                    "frame_id": string;
                    "user_id": string;
                };
                Update: {
                    "business_id"?: string;
                    "frame_id"?: string;
                    "user_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "achievement_legacy_frames_business_id_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "achievement_legacy_frames_user_id_fkey";
                        columns: [
                            "user_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "achievement_manual_awards": {
                Row: {
                    "achievement_id": string;
                    "actor_id": string;
                    "business_id": string;
                    "created_at": string;
                    "customer_id": string;
                };
                Insert: {
                    "achievement_id": string;
                    "actor_id": string;
                    "business_id": string;
                    "created_at"?: string;
                    "customer_id": string;
                };
                Update: {
                    "achievement_id"?: string;
                    "actor_id"?: string;
                    "business_id"?: string;
                    "created_at"?: string;
                    "customer_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "achievement_manual_awards_actor_id_fkey";
                        columns: [
                            "actor_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "achievement_manual_awards_business_id_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "achievement_manual_awards_customer_id_fkey";
                        columns: [
                            "customer_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "achievement_point_claims": {
                Row: {
                    "achievement_id": string;
                    "business_id": string;
                    "created_at": string;
                    "customer_id": string;
                    "id": string;
                    "points_awarded": number;
                };
                Insert: {
                    "achievement_id": string;
                    "business_id": string;
                    "created_at"?: string;
                    "customer_id": string;
                    "id"?: string;
                    "points_awarded": number;
                };
                Update: {
                    "achievement_id"?: string;
                    "business_id"?: string;
                    "created_at"?: string;
                    "customer_id"?: string;
                    "id"?: string;
                    "points_awarded"?: number;
                };
                Relationships: [
                    {
                        foreignKeyName: "achievement_point_claims_business_id_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "achievement_point_claims_customer_id_fkey";
                        columns: [
                            "customer_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "achievement_settings": {
                Row: {
                    "active_ids": (string)[];
                    "business_id": string;
                    "enabled": boolean;
                    "first_bonus": number;
                    "first_goal": number;
                    "quiet_bonus": number;
                    "quiet_days": (number)[];
                    "quiet_end": number;
                    "quiet_goal": number;
                    "quiet_start": number;
                    "regular_bonus": number;
                    "regular_goal": number;
                };
                Insert: {
                    "active_ids"?: (string)[];
                    "business_id": string;
                    "enabled"?: boolean;
                    "first_bonus"?: number;
                    "first_goal"?: number;
                    "quiet_bonus"?: number;
                    "quiet_days"?: (number)[];
                    "quiet_end"?: number;
                    "quiet_goal"?: number;
                    "quiet_start"?: number;
                    "regular_bonus"?: number;
                    "regular_goal"?: number;
                };
                Update: {
                    "active_ids"?: (string)[];
                    "business_id"?: string;
                    "enabled"?: boolean;
                    "first_bonus"?: number;
                    "first_goal"?: number;
                    "quiet_bonus"?: number;
                    "quiet_days"?: (number)[];
                    "quiet_end"?: number;
                    "quiet_goal"?: number;
                    "quiet_start"?: number;
                    "regular_bonus"?: number;
                    "regular_goal"?: number;
                };
                Relationships: [
                    {
                        foreignKeyName: "achievement_settings_business_id_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: true;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "business_entitlements": {
                Row: {
                    "business_id": string;
                    "created_at": string;
                    "loyalty_enabled": boolean;
                    "updated_at": string;
                };
                Insert: {
                    "business_id": string;
                    "created_at"?: string;
                    "loyalty_enabled"?: boolean;
                    "updated_at"?: string;
                };
                Update: {
                    "business_id"?: string;
                    "created_at"?: string;
                    "loyalty_enabled"?: boolean;
                    "updated_at"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "business_entitlements_business_id_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: true;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "business_memberships": {
                Row: {
                    "business_id": string;
                    "created_at": string;
                    "role": string;
                    "user_id": string;
                };
                Insert: {
                    "business_id": string;
                    "created_at"?: string;
                    "role": string;
                    "user_id": string;
                };
                Update: {
                    "business_id"?: string;
                    "created_at"?: string;
                    "role"?: string;
                    "user_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "business_memberships_business_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "business_memberships_profile_fkey";
                        columns: [
                            "user_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "business_presentation": {
                Row: {
                    "accent": string;
                    "address": string;
                    "backdrop": string;
                    "business_id": string;
                    "card_palette": string;
                    "city": string;
                    "contact_phone": string;
                    "country_code": string;
                    "created_at": string;
                    "description": string;
                    "font_preset": string;
                    "google_maps_url": string;
                    "instagram_handle": string;
                    "logo_path": string | null;
                    "radius": string;
                    "product_layout": string;
                    "region": string;
                    "tagline": string;
                    "template": string;
                    "text_tone": string;
                    "updated_at": string;
                    "website_url": string;
                };
                Insert: {
                    "accent"?: string;
                    "address"?: string;
                    "backdrop"?: string;
                    "business_id": string;
                    "card_palette"?: string;
                    "city"?: string;
                    "contact_phone"?: string;
                    "country_code"?: string;
                    "created_at"?: string;
                    "description"?: string;
                    "font_preset"?: string;
                    "google_maps_url"?: string;
                    "instagram_handle"?: string;
                    "logo_path"?: string | null;
                    "radius"?: string;
                    "product_layout"?: string;
                    "region"?: string;
                    "tagline"?: string;
                    "template"?: string;
                    "text_tone"?: string;
                    "updated_at"?: string;
                    "website_url"?: string;
                };
                Update: {
                    "accent"?: string;
                    "address"?: string;
                    "backdrop"?: string;
                    "business_id"?: string;
                    "card_palette"?: string;
                    "city"?: string;
                    "contact_phone"?: string;
                    "country_code"?: string;
                    "created_at"?: string;
                    "description"?: string;
                    "font_preset"?: string;
                    "google_maps_url"?: string;
                    "instagram_handle"?: string;
                    "logo_path"?: string | null;
                    "radius"?: string;
                    "product_layout"?: string;
                    "region"?: string;
                    "tagline"?: string;
                    "template"?: string;
                    "text_tone"?: string;
                    "updated_at"?: string;
                    "website_url"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "business_presentation_business_id_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: true;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "businesses": {
                Row: {
                    "created_at": string;
                    "currency_code": string;
                    "id": string;
                    "is_active": boolean;
                    "is_published": boolean;
                    "name": string;
                    "slug": string;
                    "timezone": string;
                    "updated_at": string;
                };
                Insert: {
                    "created_at"?: string;
                    "currency_code"?: string;
                    "id"?: string;
                    "is_active"?: boolean;
                    "is_published"?: boolean;
                    "name": string;
                    "slug": string;
                    "timezone": string;
                    "updated_at"?: string;
                };
                Update: {
                    "created_at"?: string;
                    "currency_code"?: string;
                    "id"?: string;
                    "is_active"?: boolean;
                    "is_published"?: boolean;
                    "name"?: string;
                    "slug"?: string;
                    "timezone"?: string;
                    "updated_at"?: string;
                };
                Relationships: [
                ];
            };
            "loyalty_ranking_settings": {
                Row: {
                    "business_id": string;
                    "enabled": boolean;
                    "monthly_enabled": boolean;
                    "monthly_prize_note": string;
                    "monthly_top1_points": number;
                    "monthly_top2_points": number;
                    "monthly_top3_points": number;
                    "updated_at": string;
                    "weekly_enabled": boolean;
                    "weekly_prize_note": string;
                    "weekly_top1_points": number;
                    "weekly_top2_points": number;
                    "weekly_top3_points": number;
                };
                Insert: {
                    "business_id": string;
                    "enabled"?: boolean;
                    "monthly_enabled"?: boolean;
                    "monthly_prize_note"?: string;
                    "monthly_top1_points"?: number;
                    "monthly_top2_points"?: number;
                    "monthly_top3_points"?: number;
                    "updated_at"?: string;
                    "weekly_enabled"?: boolean;
                    "weekly_prize_note"?: string;
                    "weekly_top1_points"?: number;
                    "weekly_top2_points"?: number;
                    "weekly_top3_points"?: number;
                };
                Update: {
                    "business_id"?: string;
                    "enabled"?: boolean;
                    "monthly_enabled"?: boolean;
                    "monthly_prize_note"?: string;
                    "monthly_top1_points"?: number;
                    "monthly_top2_points"?: number;
                    "monthly_top3_points"?: number;
                    "updated_at"?: string;
                    "weekly_enabled"?: boolean;
                    "weekly_prize_note"?: string;
                    "weekly_top1_points"?: number;
                    "weekly_top2_points"?: number;
                    "weekly_top3_points"?: number;
                };
                Relationships: [
                    {
                        foreignKeyName: "loyalty_ranking_settings_business_id_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: true;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "loyalty_settings": {
                Row: {
                    "business_id": string;
                    "created_at": string;
                    "currency_per_point": number;
                    "points_enabled": boolean;
                    "updated_at": string;
                };
                Insert: {
                    "business_id": string;
                    "created_at"?: string;
                    "currency_per_point"?: number;
                    "points_enabled"?: boolean;
                    "updated_at"?: string;
                };
                Update: {
                    "business_id"?: string;
                    "created_at"?: string;
                    "currency_per_point"?: number;
                    "points_enabled"?: boolean;
                    "updated_at"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "loyalty_settings_business_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: true;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "menu_categories": {
                Row: {
                    "business_id": string;
                    "created_at": string;
                    "display_order": number;
                    "id": string;
                    "is_active": boolean;
                    "name": string;
                    "slug": string;
                    "updated_at": string;
                };
                Insert: {
                    "business_id": string;
                    "created_at"?: string;
                    "display_order"?: number;
                    "id"?: string;
                    "is_active"?: boolean;
                    "name": string;
                    "slug": string;
                    "updated_at"?: string;
                };
                Update: {
                    "business_id"?: string;
                    "created_at"?: string;
                    "display_order"?: number;
                    "id"?: string;
                    "is_active"?: boolean;
                    "name"?: string;
                    "slug"?: string;
                    "updated_at"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "menu_categories_business_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "menu_items": {
                Row: {
                    "business_id": string;
                    "category_id": string;
                    "created_at": string;
                    "description": string | null;
                    "display_order": number;
                    "id": string;
                    "image_alt": string | null;
                    "image_path": string | null;
                    "image_presentation": string;
                    "is_active": boolean;
                    "is_available": boolean;
                    "is_featured": boolean;
                    "name": string;
                    "price_amount": number;
                    "updated_at": string;
                };
                Insert: {
                    "business_id": string;
                    "category_id": string;
                    "created_at"?: string;
                    "description"?: string | null;
                    "display_order"?: number;
                    "id"?: string;
                    "image_alt"?: string | null;
                    "image_path"?: string | null;
                    "image_presentation"?: string;
                    "is_active"?: boolean;
                    "is_available"?: boolean;
                    "is_featured"?: boolean;
                    "name": string;
                    "price_amount": number;
                    "updated_at"?: string;
                };
                Update: {
                    "business_id"?: string;
                    "category_id"?: string;
                    "created_at"?: string;
                    "description"?: string | null;
                    "display_order"?: number;
                    "id"?: string;
                    "image_alt"?: string | null;
                    "image_path"?: string | null;
                    "image_presentation"?: string;
                    "is_active"?: boolean;
                    "is_available"?: boolean;
                    "is_featured"?: boolean;
                    "name"?: string;
                    "price_amount"?: number;
                    "updated_at"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "menu_items_business_category_fkey";
                        columns: [
                            "business_id",
                            "category_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "menu_categories";
                        referencedColumns: [
                            "business_id",
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "menu_items_business_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "point_transactions": {
                Row: {
                    "actor_id": string;
                    "actor_role": string;
                    "business_id": string;
                    "created_at": string;
                    "currency_code": string;
                    "currency_per_point": number;
                    "customer_code": string;
                    "customer_id": string;
                    "entry_type": string;
                    "id": string;
                    "paid_amount": number;
                    "points_delta": number;
                    "reason": string | null;
                    "reference": string | null;
                    "request_id": string;
                    "reverses_id": string | null;
                };
                Insert: {
                    "actor_id": string;
                    "actor_role": string;
                    "business_id": string;
                    "created_at"?: string;
                    "currency_code"?: string;
                    "currency_per_point": number;
                    "customer_code": string;
                    "customer_id": string;
                    "entry_type": string;
                    "id"?: string;
                    "paid_amount": number;
                    "points_delta": number;
                    "reason"?: string | null;
                    "reference"?: string | null;
                    "request_id": string;
                    "reverses_id"?: string | null;
                };
                Update: {
                    "actor_id"?: string;
                    "actor_role"?: string;
                    "business_id"?: string;
                    "created_at"?: string;
                    "currency_code"?: string;
                    "currency_per_point"?: number;
                    "customer_code"?: string;
                    "customer_id"?: string;
                    "entry_type"?: string;
                    "id"?: string;
                    "paid_amount"?: number;
                    "points_delta"?: number;
                    "reason"?: string | null;
                    "reference"?: string | null;
                    "request_id"?: string;
                    "reverses_id"?: string | null;
                };
                Relationships: [
                    {
                        foreignKeyName: "point_transactions_actor_id_fkey";
                        columns: [
                            "actor_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "point_transactions_business_id_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "point_transactions_customer_id_fkey";
                        columns: [
                            "customer_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "point_transactions_reversal_fkey";
                        columns: [
                            "business_id",
                            "reverses_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "point_transactions";
                        referencedColumns: [
                            "business_id",
                            "id"
                        ];
                    }
                ];
            };
            "profiles": {
                Row: {
                    "created_at": string;
                    "customer_code": string;
                    "display_name": string | null;
                    "id": string;
                    "ranking_avatar_visible": boolean;
                    "ranking_hidden": boolean;
                    "ranking_nick": string | null;
                    "updated_at": string;
                };
                Insert: {
                    "created_at"?: string;
                    "customer_code"?: string;
                    "display_name"?: string | null;
                    "id": string;
                    "ranking_avatar_visible"?: boolean;
                    "ranking_hidden"?: boolean;
                    "ranking_nick"?: string | null;
                    "updated_at"?: string;
                };
                Update: {
                    "created_at"?: string;
                    "customer_code"?: string;
                    "display_name"?: string | null;
                    "id"?: string;
                    "ranking_avatar_visible"?: boolean;
                    "ranking_hidden"?: boolean;
                    "ranking_nick"?: string | null;
                    "updated_at"?: string;
                };
                Relationships: [
                ];
            };
            "purchase_claim_tokens": {
                Row: {
                    "actor_id": string;
                    "actor_role": string;
                    "business_id": string;
                    "cancelled_at": string | null;
                    "claimed_at": string | null;
                    "claimed_by": string | null;
                    "created_at": string;
                    "currency_per_point": number;
                    "expires_at": string;
                    "id": string;
                    "paid_amount": number;
                    "points_preview": number;
                    "reference": string | null;
                    "request_id": string;
                    "transaction_id": string | null;
                };
                Insert: {
                    "actor_id": string;
                    "actor_role": string;
                    "business_id": string;
                    "cancelled_at"?: string | null;
                    "claimed_at"?: string | null;
                    "claimed_by"?: string | null;
                    "created_at"?: string;
                    "currency_per_point": number;
                    "expires_at": string;
                    "id"?: string;
                    "paid_amount": number;
                    "points_preview": number;
                    "reference"?: string | null;
                    "request_id": string;
                    "transaction_id"?: string | null;
                };
                Update: {
                    "actor_id"?: string;
                    "actor_role"?: string;
                    "business_id"?: string;
                    "cancelled_at"?: string | null;
                    "claimed_at"?: string | null;
                    "claimed_by"?: string | null;
                    "created_at"?: string;
                    "currency_per_point"?: number;
                    "expires_at"?: string;
                    "id"?: string;
                    "paid_amount"?: number;
                    "points_preview"?: number;
                    "reference"?: string | null;
                    "request_id"?: string;
                    "transaction_id"?: string | null;
                };
                Relationships: [
                    {
                        foreignKeyName: "purchase_claim_tokens_actor_id_fkey";
                        columns: [
                            "actor_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "purchase_claim_tokens_business_id_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "purchase_claim_tokens_business_id_transaction_id_fkey";
                        columns: [
                            "business_id",
                            "transaction_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "point_transactions";
                        referencedColumns: [
                            "business_id",
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "purchase_claim_tokens_claimed_by_fkey";
                        columns: [
                            "claimed_by"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "purchase_requests": {
                Row: {
                    "business_id": string;
                    "created_at": string;
                    "customer_id": string;
                    "customer_name": string | null;
                    "decided_at": string | null;
                    "decided_by": string | null;
                    "id": string;
                    "items": NonNullable<Json>;
                    "points": number;
                    "request_id": string;
                    "status": string;
                    "table_number": number | null;
                    "total": number;
                };
                Insert: {
                    "business_id": string;
                    "created_at"?: string;
                    "customer_id": string;
                    "customer_name"?: string | null;
                    "decided_at"?: string | null;
                    "decided_by"?: string | null;
                    "id"?: string;
                    "items": NonNullable<Json>;
                    "points": number;
                    "request_id": string;
                    "status": string;
                    "table_number"?: number | null;
                    "total": number;
                };
                Update: {
                    "business_id"?: string;
                    "created_at"?: string;
                    "customer_id"?: string;
                    "customer_name"?: string | null;
                    "decided_at"?: string | null;
                    "decided_by"?: string | null;
                    "id"?: string;
                    "items"?: NonNullable<Json>;
                    "points"?: number;
                    "request_id"?: string;
                    "status"?: string;
                    "table_number"?: number | null;
                    "total"?: number;
                };
                Relationships: [
                    {
                        foreignKeyName: "purchase_requests_business_id_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "purchase_requests_customer_id_fkey";
                        columns: [
                            "customer_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "purchase_requests_decided_by_fkey";
                        columns: [
                            "decided_by"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "purchase_settings": {
                Row: {
                    "business_id": string;
                    "enabled": boolean;
                    "item_ids": (string)[];
                    "require_table": boolean;
                };
                Insert: {
                    "business_id": string;
                    "enabled"?: boolean;
                    "item_ids"?: (string)[];
                    "require_table"?: boolean;
                };
                Update: {
                    "business_id"?: string;
                    "enabled"?: boolean;
                    "item_ids"?: (string)[];
                    "require_table"?: boolean;
                };
                Relationships: [
                    {
                        foreignKeyName: "purchase_settings_business_id_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: true;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "ranking_monthly_cosmetics": {
                Row: {
                    "business_id": string;
                    "customer_id": string;
                    "period_key": string;
                    "period_kind": string | null;
                    "rank_position": number;
                };
                Insert: {
                    "business_id": string;
                    "customer_id": string;
                    "period_key": string;
                    "period_kind"?: never;
                    "rank_position": number;
                };
                Update: {
                    "business_id"?: string;
                    "customer_id"?: string;
                    "period_key"?: string;
                    "period_kind"?: never;
                    "rank_position"?: number;
                };
                Relationships: [
                    {
                        foreignKeyName: "ranking_monthly_cosmetics_business_id_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "ranking_monthly_cosmetics_business_id_period_kind_period_k_fkey";
                        columns: [
                            "business_id",
                            "period_kind",
                            "period_key"
                        ];
                        isOneToOne: false;
                        referencedRelation: "ranking_period_closures";
                        referencedColumns: [
                            "business_id",
                            "period_kind",
                            "period_key"
                        ];
                    },
                    {
                        foreignKeyName: "ranking_monthly_cosmetics_customer_id_fkey";
                        columns: [
                            "customer_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "ranking_period_awards": {
                Row: {
                    "awarded_by": string;
                    "business_id": string;
                    "created_at": string;
                    "customer_id": string;
                    "id": string;
                    "period_key": string;
                    "period_kind": string;
                    "points_awarded": number;
                    "rank_position": number;
                };
                Insert: {
                    "awarded_by": string;
                    "business_id": string;
                    "created_at"?: string;
                    "customer_id": string;
                    "id"?: string;
                    "period_key": string;
                    "period_kind": string;
                    "points_awarded": number;
                    "rank_position": number;
                };
                Update: {
                    "awarded_by"?: string;
                    "business_id"?: string;
                    "created_at"?: string;
                    "customer_id"?: string;
                    "id"?: string;
                    "period_key"?: string;
                    "period_kind"?: string;
                    "points_awarded"?: number;
                    "rank_position"?: number;
                };
                Relationships: [
                    {
                        foreignKeyName: "ranking_period_awards_awarded_by_fkey";
                        columns: [
                            "awarded_by"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "ranking_period_awards_business_id_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "ranking_period_awards_customer_id_fkey";
                        columns: [
                            "customer_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "ranking_period_closures": {
                Row: {
                    "business_id": string;
                    "closed_at": string;
                    "closed_by": string;
                    "period_key": string;
                    "period_kind": string;
                };
                Insert: {
                    "business_id": string;
                    "closed_at"?: string;
                    "closed_by": string;
                    "period_key": string;
                    "period_kind": string;
                };
                Update: {
                    "business_id"?: string;
                    "closed_at"?: string;
                    "closed_by"?: string;
                    "period_key"?: string;
                    "period_kind"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "ranking_period_closures_business_id_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "ranking_period_closures_closed_by_fkey";
                        columns: [
                            "closed_by"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "reward_offers": {
                Row: {
                    "business_id": string;
                    "created_at": string;
                    "description": string;
                    "discount_amount": number | null;
                    "display_order": number;
                    "id": string;
                    "is_active": boolean;
                    "points_cost": number;
                    "reward_type": string;
                    "title": string;
                    "updated_at": string;
                };
                Insert: {
                    "business_id": string;
                    "created_at"?: string;
                    "description"?: string;
                    "discount_amount"?: number | null;
                    "display_order"?: number;
                    "id"?: string;
                    "is_active"?: boolean;
                    "points_cost": number;
                    "reward_type"?: string;
                    "title"?: string;
                    "updated_at"?: string;
                };
                Update: {
                    "business_id"?: string;
                    "created_at"?: string;
                    "description"?: string;
                    "discount_amount"?: number | null;
                    "display_order"?: number;
                    "id"?: string;
                    "is_active"?: boolean;
                    "points_cost"?: number;
                    "reward_type"?: string;
                    "title"?: string;
                    "updated_at"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "reward_offers_business_id_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    }
                ];
            };
            "reward_redemption_uses": {
                Row: {
                    "actor_id": string;
                    "applied_discount": number | null;
                    "business_id": string;
                    "created_at": string;
                    "purchase_total": number | null;
                    "redemption_id": string;
                    "reference": string | null;
                    "request_id": string;
                };
                Insert: {
                    "actor_id": string;
                    "applied_discount"?: number | null;
                    "business_id": string;
                    "created_at"?: string;
                    "purchase_total"?: number | null;
                    "redemption_id": string;
                    "reference"?: string | null;
                    "request_id": string;
                };
                Update: {
                    "actor_id"?: string;
                    "applied_discount"?: number | null;
                    "business_id"?: string;
                    "created_at"?: string;
                    "purchase_total"?: number | null;
                    "redemption_id"?: string;
                    "reference"?: string | null;
                    "request_id"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "reward_redemption_uses_actor_id_fkey";
                        columns: [
                            "actor_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "reward_redemption_uses_business_id_redemption_id_fkey";
                        columns: [
                            "business_id",
                            "redemption_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "reward_redemptions";
                        referencedColumns: [
                            "business_id",
                            "id"
                        ];
                    }
                ];
            };
            "reward_redemptions": {
                Row: {
                    "business_id": string;
                    "created_at": string;
                    "customer_id": string;
                    "discount_amount": number | null;
                    "id": string;
                    "offer_id": string | null;
                    "points_cost": number;
                    "request_id": string;
                    "reward_description": string;
                    "reward_title": string;
                    "reward_type": string;
                };
                Insert: {
                    "business_id": string;
                    "created_at"?: string;
                    "customer_id": string;
                    "discount_amount"?: number | null;
                    "id"?: string;
                    "offer_id"?: string | null;
                    "points_cost": number;
                    "request_id": string;
                    "reward_description"?: string;
                    "reward_title"?: string;
                    "reward_type"?: string;
                };
                Update: {
                    "business_id"?: string;
                    "created_at"?: string;
                    "customer_id"?: string;
                    "discount_amount"?: number | null;
                    "id"?: string;
                    "offer_id"?: string | null;
                    "points_cost"?: number;
                    "request_id"?: string;
                    "reward_description"?: string;
                    "reward_title"?: string;
                    "reward_type"?: string;
                };
                Relationships: [
                    {
                        foreignKeyName: "reward_redemptions_business_id_fkey";
                        columns: [
                            "business_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "businesses";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "reward_redemptions_customer_id_fkey";
                        columns: [
                            "customer_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "profiles";
                        referencedColumns: [
                            "id"
                        ];
                    },
                    {
                        foreignKeyName: "reward_redemptions_offer_fkey";
                        columns: [
                            "business_id",
                            "offer_id"
                        ];
                        isOneToOne: false;
                        referencedRelation: "reward_offers";
                        referencedColumns: [
                            "business_id",
                            "id"
                        ];
                    }
                ];
            };
        };
        Views: {
            [_ in never]: never;
        };
        Functions: {
            "achievement_profile": {
                Args: {
                    "target_business": string;
                };
                Returns: Json;
            };
            "award_manual_achievement": {
                Args: {
                    "achievement_id": string;
                    "customer_code": string;
                    "target_business": string;
                };
                Returns: Json;
            };
            "award_ranking_winners": {
                Args: {
                    "business_id": string;
                    "period_kind": string;
                };
                Returns: Json;
            };
            "business_metrics": {
                Args: {
                    "period_days": number;
                    "target_business": string;
                };
                Returns: Json;
            };
            "cancel_purchase_claim_qr": {
                Args: {
                    "business_id": string;
                    "token_id": string;
                };
                Returns: Json;
            };
            "claim_achievement_bonus": {
                Args: {
                    "achievement_id": string;
                    "target_business": string;
                };
                Returns: Json;
            };
            "claim_purchase_qr": {
                Args: {
                    "business_id": string;
                    "token_id": string;
                };
                Returns: Json;
            };
            "claim_reward": {
                Args: {
                    "business_id": string;
                    "offer_id"?: string;
                    "request_id": string;
                };
                Returns: Json;
            };
            "close_ranking_period": {
                Args: {
                    "business_id": string;
                    "expected_period_key": string;
                    "period_kind": string;
                };
                Returns: Json;
            };
            "create_purchase_claim_qr": {
                Args: {
                    "business_id": string;
                    "paid_amount": Json;
                    "reference"?: string;
                    "request_id": string;
                };
                Returns: Json;
            };
            "credit_points": {
                Args: {
                    "business_id": string;
                    "customer_code": string;
                    "paid_amount": Json;
                    "reference"?: string;
                    "request_id": string;
                };
                Returns: Json;
            };
            "decide_purchase_request": {
                Args: {
                    "accept": boolean;
                    "business_id": string;
                    "order_id": string;
                };
                Returns: Json;
            };
            "equip_achievement": {
                Args: {
                    "selected_frame": string;
                    "selected_title": string;
                    "target_business": string;
                };
                Returns: Json;
            };
            "get_business_ranking": {
                Args: {
                    "business_id": string;
                    "period_kind"?: string;
                };
                Returns: Json;
            };
            "get_loyalty_history": {
                Args: {
                    "before_id"?: string;
                    "before_time"?: string;
                    "business_id": string;
                    "page_size"?: number;
                };
                Returns: Json;
            };
            "get_my_loyalty": {
                Args: {
                    "before_id"?: string;
                    "before_time"?: string;
                    "business_id": string;
                    "page_size"?: number;
                };
                Returns: Json;
            };
            "get_my_rewards": {
                Args: {
                    "business_id": string;
                };
                Returns: Json;
            };
            "get_purchase_claim_status": {
                Args: {
                    "business_id": string;
                    "token_id": string;
                };
                Returns: Json;
            };
            "get_purchase_settings": {
                Args: {
                    "business_id": string;
                };
                Returns: Json;
            };
            "is_current_user_platform_admin": {
                Args: Record<PropertyKey, never>;
                Returns: boolean;
            };
            "list_admin_rewards": {
                Args: {
                    "business_id": string;
                };
                Returns: Json;
            };
            "list_purchase_requests": {
                Args: {
                    "business_id": string;
                    "staff": boolean;
                };
                Returns: Json;
            };
            "list_reward_requests": {
                Args: {
                    "before_id"?: string;
                    "before_time"?: string;
                    "business_id": string;
                    "filter"?: string;
                    "page_size"?: number;
                };
                Returns: Json;
            };
            "list_reward_vouchers": {
                Args: {
                    "before_id"?: string;
                    "before_time"?: string;
                    "business_id": string;
                    "page_size"?: number;
                };
                Returns: Json;
            };
            "lookup_loyalty_customer": {
                Args: {
                    "business_id": string;
                    "customer_code": string;
                };
                Returns: Json;
            };
            "lookup_reward_voucher": {
                Args: {
                    "business_id": string;
                    "voucher_id": string;
                };
                Returns: Json;
            };
            "ranking_avatar_path": {
                Args: {
                    "avatar_id": string;
                };
                Returns: string;
            };
            "ranking_avatar_paths": {
                Args: {
                    "avatar_ids": string[];
                };
                Returns: {
                    "avatar_id": string;
                    "object_path": string;
                }[];
            };
            "reject_reward_request": {
                Args: {
                    "business_id": string;
                    "request_id": string;
                    "voucher_id": string;
                };
                Returns: Json;
            };
            "reverse_credit": {
                Args: {
                    "business_id": string;
                    "original_id": string;
                    "reason": string;
                    "request_id": string;
                };
                Returns: Json;
            };
            "save_achievement_settings": {
                Args: {
                    "settings": Json;
                    "target_business": string;
                };
                Returns: Json;
            };
            "save_purchase_settings": {
                Args: {
                    "business_id": string;
                    "enabled": boolean;
                    "item_ids": (string)[];
                    "require_table": boolean;
                };
                Returns: Json;
            };
            "save_ranking_settings": {
                Args: {
                    "business_id": string;
                    "settings": Json;
                };
                Returns: Json;
            };
            "save_reward_offer": {
                Args: {
                    "business_id": string;
                    "offer": Json;
                };
                Returns: Json;
            };
            "submit_purchase_request": {
                Args: {
                    "business_id": string;
                    "customer_name": string;
                    "items": Json;
                    "request_id": string;
                    "table_number": number;
                };
                Returns: Json;
            };
            "update_loyalty_rule": {
                Args: {
                    "business_id": string;
                    "currency_per_point": Json;
                    "points_enabled": boolean;
                };
                Returns: Json;
            };
            "use_reward_voucher": {
                Args: {
                    "business_id": string;
                    "purchase_total"?: Json;
                    "reference"?: string;
                    "request_id": string;
                    "voucher_id": string;
                };
                Returns: Json;
            };
        };
        Enums: {
            [_ in never]: never;
        };
        CompositeTypes: {
            [_ in never]: never;
        };
    };
};
type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;
type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];
export type Tables<DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) | {
    schema: keyof DatabaseWithoutInternals;
}, TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] & DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"]) : never = never> = DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] & DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
    Row: infer R;
} ? R : never : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
    Row: infer R;
} ? R : never : never;
export type TablesInsert<DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | {
    schema: keyof DatabaseWithoutInternals;
}, TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] : never = never> = DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
    Insert: infer I;
} ? I : never : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
    Insert: infer I;
} ? I : never : never;
export type TablesUpdate<DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | {
    schema: keyof DatabaseWithoutInternals;
}, TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] : never = never> = DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
    Update: infer U;
} ? U : never : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
    Update: infer U;
} ? U : never : never;
export type Enums<DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"] | {
    schema: keyof DatabaseWithoutInternals;
}, EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"] : never = never> = DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName] : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"] ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions] : never;
export type CompositeTypes<PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"] | {
    schema: keyof DatabaseWithoutInternals;
}, CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"] : never = never> = PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName] : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"] ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions] : never;
export const Constants = {
    "private": {
        Enums: {}
    }, "public": {
        Enums: {}
    }
} as const;
