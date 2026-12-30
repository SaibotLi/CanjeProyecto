import type { AppClient } from '../auth/authData'
import type { Database } from '../../../../../supabase/types/database.types'
import { isBusinessSlug } from './businessRoutes'

export type Presentation = Omit<Database['public']['Tables']['business_presentation']['Row'], 'created_at' | 'updated_at'>
export type Business = { id: string; slug: string; name: string; isActive: boolean; isPublished: boolean; currency: string; timezone: string; loyaltyEnabled: boolean; presentation: Presentation }
const columns = 'id,slug,name,is_active,is_published,currency_code,timezone,business_entitlements(business_id,loyalty_enabled),business_presentation(business_id,accent,address,backdrop,card_palette,city,contact_phone,country_code,description,font_preset,google_maps_url,instagram_handle,logo_path,radius,product_layout,region,tagline,template,text_tone,website_url)' as const
export async function readBusiness(client: AppClient, slug: string, signal: AbortSignal): Promise<Business | null> {
  if (!isBusinessSlug(slug)) return null
  const { data, error } = await client.from('businesses').select(columns).eq('slug',slug).abortSignal(signal).maybeSingle()
  if (error) throw new Error('No pudimos cargar el comercio.')
  if (!data) return null
  if (data.slug !== slug || data.business_entitlements?.business_id !== data.id || data.business_presentation?.business_id !== data.id) throw new Error('Configuración del comercio incompleta.')
  return { id:data.id,slug:data.slug,name:data.name,isActive:data.is_active,isPublished:data.is_published,currency:data.currency_code,timezone:data.timezone,
    loyaltyEnabled:data.business_entitlements.loyalty_enabled,presentation:data.business_presentation as Presentation }
}
