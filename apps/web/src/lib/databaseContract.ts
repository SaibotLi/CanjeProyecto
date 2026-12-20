import type {Database} from '../../../../supabase/types/database.types'

// PostgREST's generated types don't model nullable required function
// parameters. SQL equip_achievement explicitly accepts NULL to unequip.
// Keep the generated schema authoritative for every other argument and result.
type DeliveryOptions = import('../features/delivery/deliveryModel').DeliveryOptions
type DeliveryOrder = import('../features/delivery/deliveryModel').DeliveryOrder
type Functions = Database['public']['Functions']
type Equipment = Functions['equip_achievement']
type EquipmentArgs = Equipment['Args']
type NullableEquipmentArgs = {
  [K in keyof EquipmentArgs]: K extends 'selected_title' | 'selected_frame'
    ? EquipmentArgs[K] | null
    : EquipmentArgs[K]
}

export type AppDatabase = Omit<Database, 'public'> & {
  public: Omit<Database['public'], 'Functions'> & {
    Functions: Omit<Functions, 'equip_achievement' | 'submit_purchase_request' | 'get_purchase_settings' | 'save_purchase_settings' | 'list_purchase_requests' | 'decide_purchase_request'> & {
      delivery_options: {Args: {p_business: string; p_manage?: boolean}; Returns: DeliveryOptions | null}
      save_delivery_options: {Args: {p_business: string; p_enabled: boolean; p_pay_on_delivery: boolean; p_link: string; p_fee: number; p_area: string}; Returns: undefined}
      submit_delivery_order: {Args: {p_business: string; p_request: string; p_name: string; p_address: string; p_phone: string; p_method: string; p_items: Record<string, number>; p_expected_total: number}; Returns: DeliveryOrder}
      list_delivery_orders: {Args: {p_business: string; p_staff: boolean}; Returns: DeliveryOrder[]}
      advance_delivery_order: {Args: {p_business: string; p_order: string; p_action: string; p_reference?: string}; Returns: undefined}
      preview_credit_reversal: { Args: { p_business: string; p_credit: string }; Returns: { balance_after: string } }
      set_product_layout: { Args: { p_business: string; p_layout: string }; Returns: string }
      create_my_business_draft: { Args: { p_name: string; p_slug: string; p_loyalty: boolean; p_request: string }; Returns: string }
      platform_activate_paid_business: { Args: { p_name: string; p_slug: string; p_email: string; p_loyalty: boolean; p_request: string }; Returns: string }
      paid_menu_status: { Args: { p_business: string }; Returns: string }
      import_paid_menu: { Args: { p_business: string; p_draft: import('../../../../supabase/types/database.types').Json }; Returns: undefined }
      publish_paid_menu: { Args: { p_business: string }; Returns: undefined }
      platform_create_business: { Args: { p_name: string; p_slug: string; p_email: string; p_loyalty: boolean; p_request: string }; Returns: string }
      list_business_staff: { Args: { p_business: string }; Returns: { user_id: string; display_name: string | null }[] }
      add_business_staff: { Args: { p_business: string; p_email: string }; Returns: boolean }
      remove_business_staff: { Args: { p_business: string; p_user: string }; Returns: boolean }
      platform_set_business_logo: { Args: { p_business: string; p_path: string }; Returns: undefined }
      platform_assign_owner: { Args: { p_business: string; p_email: string }; Returns: boolean }
      platform_publish_business: { Args: { p_business: string }; Returns: undefined }
      get_purchase_settings: { Args: { business_id: string }; Returns: import('../../../../supabase/types/database.types').Json }
      save_purchase_settings: { Args: { business_id: string; enabled: boolean; require_table: boolean; item_ids: string[] }; Returns: import('../../../../supabase/types/database.types').Json }
      submit_purchase_request: { Args: { business_id: string; request_id: string; customer_name: string; table_number: number | null; items: import('../../../../supabase/types/database.types').Json }; Returns: import('../../../../supabase/types/database.types').Json }
      list_purchase_requests: { Args: { business_id: string; staff: boolean }; Returns: import('../../../../supabase/types/database.types').Json }
      decide_purchase_request: { Args: { business_id: string; order_id: string; accept: boolean }; Returns: import('../../../../supabase/types/database.types').Json }
      equip_achievement: Omit<Equipment, 'Args'> & {Args: NullableEquipmentArgs}
    }
  }
}

