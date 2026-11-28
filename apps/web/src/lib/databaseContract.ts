import type {Database} from '../../../../supabase/types/database.types'

// PostgREST's generated types don't model nullable required function
// parameters. SQL equip_achievement explicitly accepts NULL to unequip.
// Keep the generated schema authoritative for every other argument and result.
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
    Functions: Omit<Functions, 'equip_achievement'> & {
      equip_achievement: Omit<Equipment, 'Args'> & {Args: NullableEquipmentArgs}
    }
  }
}
