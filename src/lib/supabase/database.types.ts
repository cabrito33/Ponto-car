
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {

  "public": {
          Tables: {
            "crm_contact_points": {
                  Row: {
                    "contact_id": string,"created_at": string,"id": string,"kind": string,"normalized_value": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contact_id": string,"created_at"?: string,"id"?: string,"kind": string,"normalized_value": string
                  }
                  Update: {
                    "contact_id"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"normalized_value"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crm_contact_points_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "crm_contacts"
      referencedColumns: ["id"]
    }
                  ]
                },"crm_contacts": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"revision": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"revision"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"revision"?: number,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"crm_events": {
                  Row: {
                    "action": string,"actor_id": string | null,"contact_id": string | null,"entity": string,"entity_id": string,"from_assignee_id": string | null,"from_scheduled_at": string | null,"from_stage": string | null,"from_task_status": string | null,"from_test_drive_status": string | null,"id": string,"occurred_at": string,"opportunity_id": string | null,"request_id": string | null,"shared_channel_confirmed": boolean,"to_assignee_id": string | null,"to_scheduled_at": string | null,"to_stage": string | null,"to_task_status": string | null,"to_test_drive_status": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"contact_id"?: string | null,"entity": string,"entity_id": string,"from_assignee_id"?: string | null,"from_scheduled_at"?: string | null,"from_stage"?: string | null,"from_task_status"?: string | null,"from_test_drive_status"?: string | null,"id"?: string,"occurred_at"?: string,"opportunity_id"?: string | null,"request_id"?: string | null,"shared_channel_confirmed"?: boolean,"to_assignee_id"?: string | null,"to_scheduled_at"?: string | null,"to_stage"?: string | null,"to_task_status"?: string | null,"to_test_drive_status"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"contact_id"?: string | null,"entity"?: string,"entity_id"?: string,"from_assignee_id"?: string | null,"from_scheduled_at"?: string | null,"from_stage"?: string | null,"from_task_status"?: string | null,"from_test_drive_status"?: string | null,"id"?: string,"occurred_at"?: string,"opportunity_id"?: string | null,"request_id"?: string | null,"shared_channel_confirmed"?: boolean,"to_assignee_id"?: string | null,"to_scheduled_at"?: string | null,"to_stage"?: string | null,"to_task_status"?: string | null,"to_test_drive_status"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "crm_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "staff_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crm_events_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "crm_contacts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crm_events_from_assignee_id_fkey"
      columns: ["from_assignee_id"]
isOneToOne: false
      referencedRelation: "staff_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crm_events_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "crm_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crm_events_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "crm_requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crm_events_to_assignee_id_fkey"
      columns: ["to_assignee_id"]
isOneToOne: false
      referencedRelation: "staff_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"crm_interactions": {
                  Row: {
                    "actor_id": string | null,"body": string | null,"created_at": string,"direction": string,"id": string,"kind": string,"occurred_at": string,"opportunity_id": string,"outcome": string | null,"request_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"body"?: string | null,"created_at"?: string,"direction": string,"id"?: string,"kind": string,"occurred_at"?: string,"opportunity_id": string,"outcome"?: string | null,"request_id"?: string | null
                  }
                  Update: {
                    "actor_id"?: string | null,"body"?: string | null,"created_at"?: string,"direction"?: string,"id"?: string,"kind"?: string,"occurred_at"?: string,"opportunity_id"?: string,"outcome"?: string | null,"request_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "crm_interactions_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "staff_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crm_interactions_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "crm_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crm_interactions_request_id_opportunity_id_fkey"
      columns: ["request_id","opportunity_id"]
isOneToOne: false
      referencedRelation: "crm_requests"
      referencedColumns: ["id","opportunity_id"]
    }
                  ]
                },"crm_opportunities": {
                  Row: {
                    "closed_at": string | null,"contact_id": string,"created_at": string,"first_contacted_at": string | null,"id": string,"loss_reason": string | null,"origin": string,"owner_id": string | null,"revision": number,"stage": string,"updated_at": string,"vehicle_id": string | null,"vehicle_label": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"contact_id": string,"created_at"?: string,"first_contacted_at"?: string | null,"id"?: string,"loss_reason"?: string | null,"origin": string,"owner_id"?: string | null,"revision"?: number,"stage"?: string,"updated_at"?: string,"vehicle_id"?: string | null,"vehicle_label"?: string | null
                  }
                  Update: {
                    "closed_at"?: string | null,"contact_id"?: string,"created_at"?: string,"first_contacted_at"?: string | null,"id"?: string,"loss_reason"?: string | null,"origin"?: string,"owner_id"?: string | null,"revision"?: number,"stage"?: string,"updated_at"?: string,"vehicle_id"?: string | null,"vehicle_label"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "crm_opportunities_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "crm_contacts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crm_opportunities_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "staff_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crm_opportunities_vehicle_id_fkey"
      columns: ["vehicle_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["id"]
    }
                  ]
                },"crm_requests": {
                  Row: {
                    "entry_point": string,"id": string,"kind": string,"message": string | null,"opportunity_id": string | null,"origin": string,"received_at": string,"reviewed_at": string | null,"reviewed_by": string | null,"status": string,"submitted_email": string | null,"submitted_name": string | null,"submitted_phone": string | null,"vehicle_id": string | null,"vehicle_label": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "entry_point": string,"id"?: string,"kind": string,"message"?: string | null,"opportunity_id"?: string | null,"origin": string,"received_at"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"submitted_email"?: string | null,"submitted_name"?: string | null,"submitted_phone"?: string | null,"vehicle_id"?: string | null,"vehicle_label"?: string | null
                  }
                  Update: {
                    "entry_point"?: string,"id"?: string,"kind"?: string,"message"?: string | null,"opportunity_id"?: string | null,"origin"?: string,"received_at"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"submitted_email"?: string | null,"submitted_name"?: string | null,"submitted_phone"?: string | null,"vehicle_id"?: string | null,"vehicle_label"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "crm_requests_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "crm_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crm_requests_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "staff_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crm_requests_vehicle_id_fkey"
      columns: ["vehicle_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["id"]
    }
                  ]
                },"crm_tasks": {
                  Row: {
                    "assignee_id": string | null,"created_at": string,"due_at": string,"id": string,"kind": string,"opportunity_id": string,"resolved_at": string | null,"revision": number,"status": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignee_id"?: string | null,"created_at"?: string,"due_at": string,"id"?: string,"kind": string,"opportunity_id": string,"resolved_at"?: string | null,"revision"?: number,"status"?: string,"title": string
                  }
                  Update: {
                    "assignee_id"?: string | null,"created_at"?: string,"due_at"?: string,"id"?: string,"kind"?: string,"opportunity_id"?: string,"resolved_at"?: string | null,"revision"?: number,"status"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crm_tasks_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "staff_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crm_tasks_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "crm_opportunities"
      referencedColumns: ["id"]
    }
                  ]
                },"crm_test_drives": {
                  Row: {
                    "preferred_from": string | null,"preferred_until": string | null,"request_id": string,"request_kind": string,"revision": number,"scheduled_at": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "preferred_from"?: string | null,"preferred_until"?: string | null,"request_id": string,"request_kind"?: string,"revision"?: number,"scheduled_at"?: string | null,"status"?: string
                  }
                  Update: {
                    "preferred_from"?: string | null,"preferred_until"?: string | null,"request_id"?: string,"request_kind"?: string,"revision"?: number,"scheduled_at"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crm_test_drives_request_id_request_kind_fkey"
      columns: ["request_id","request_kind"]
isOneToOne: false
      referencedRelation: "crm_requests"
      referencedColumns: ["id","kind"]
    }
                  ]
                },"crm_trade_ins": {
                  Row: {
                    "make": string,"mileage_km": number,"model": string,"request_id": string,"request_kind": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "make": string,"mileage_km": number,"model": string,"request_id": string,"request_kind"?: string,"year": number
                  }
                  Update: {
                    "make"?: string,"mileage_km"?: number,"model"?: string,"request_id"?: string,"request_kind"?: string,"year"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "crm_trade_ins_request_id_request_kind_fkey"
      columns: ["request_id","request_kind"]
isOneToOne: false
      referencedRelation: "crm_requests"
      referencedColumns: ["id","kind"]
    }
                  ]
                },"features": {
                  Row: {
                    "id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"name": string
                  }
                  Update: {
                    "id"?: string,"name"?: string
                  }
                  Relationships: [

                  ]
                },"photo_operations": {
                  Row: {
                    "created_at": string,"executor": string | null,"expires_at": string,"failure": string | null,"gallery_path": string | null,"generation": number,"id": string,"image_id": string,"kind": string,"lease_until": string | null,"manifest": Json | null,"requester": string,"revision": number,"source_bucket": string,"source_path": string,"source_thumbnail_path": string | null,"state": string,"target_bucket": string,"thumbnail_path": string | null,"vehicle_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"executor"?: string | null,"expires_at"?: string,"failure"?: string | null,"gallery_path"?: string | null,"generation"?: number,"id": string,"image_id": string,"kind": string,"lease_until"?: string | null,"manifest"?: Json | null,"requester": string,"revision": number,"source_bucket": string,"source_path": string,"source_thumbnail_path"?: string | null,"state"?: string,"target_bucket": string,"thumbnail_path"?: string | null,"vehicle_id": string
                  }
                  Update: {
                    "created_at"?: string,"executor"?: string | null,"expires_at"?: string,"failure"?: string | null,"gallery_path"?: string | null,"generation"?: number,"id"?: string,"image_id"?: string,"kind"?: string,"lease_until"?: string | null,"manifest"?: Json | null,"requester"?: string,"revision"?: number,"source_bucket"?: string,"source_path"?: string,"source_thumbnail_path"?: string | null,"state"?: string,"target_bucket"?: string,"thumbnail_path"?: string | null,"vehicle_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "photo_operations_vehicle_id_fkey"
      columns: ["vehicle_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_profiles": {
                  Row: {
                    "active": boolean,"created_at": string,"id": string,"name": string,"role": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"id": string,"name": string,"role"?: string,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"name"?: string,"role"?: string,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"vehicle_activity": {
                  Row: {
                    "actor": string | null,"executor": string | null,"following": Json | null,"id": string,"occurred_at": string,"operation": string,"previous": Json | null,"vehicle_id": string,"activity_actor_name": string | null
                  }
                  ComputedFields: "activity_actor_name"
                  Insert: {
                    "actor"?: string | null,"executor"?: string | null,"following"?: Json | null,"id"?: string,"occurred_at"?: string,"operation": string,"previous"?: Json | null,"vehicle_id": string
                  }
                  Update: {
                    "actor"?: string | null,"executor"?: string | null,"following"?: Json | null,"id"?: string,"occurred_at"?: string,"operation"?: string,"previous"?: Json | null,"vehicle_id"?: string
                  }
                  Relationships: [

                  ]
                },"vehicle_features": {
                  Row: {
                    "feature_id": string,"vehicle_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "feature_id": string,"vehicle_id": string
                  }
                  Update: {
                    "feature_id"?: string,"vehicle_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vehicle_features_feature_id_fkey"
      columns: ["feature_id"]
isOneToOne: false
      referencedRelation: "features"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vehicle_features_vehicle_id_fkey"
      columns: ["vehicle_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["id"]
    }
                  ]
                },"vehicle_images": {
                  Row: {
                    "alt": string,"bucket": string,"created_at": string,"id": string,"is_primary": boolean,"manifest": Json | null,"object_path": string,"photo_state": string,"position": number,"thumbnail_path": string | null,"vehicle_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alt": string,"bucket"?: string,"created_at"?: string,"id"?: string,"is_primary"?: boolean,"manifest"?: Json | null,"object_path": string,"photo_state"?: string,"position"?: number,"thumbnail_path"?: string | null,"vehicle_id": string
                  }
                  Update: {
                    "alt"?: string,"bucket"?: string,"created_at"?: string,"id"?: string,"is_primary"?: boolean,"manifest"?: Json | null,"object_path"?: string,"photo_state"?: string,"position"?: number,"thumbnail_path"?: string | null,"vehicle_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vehicle_images_vehicle_id_fkey"
      columns: ["vehicle_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["id"]
    }
                  ]
                },"vehicles": {
                  Row: {
                    "ano": number,"caixa": string,"cilindrada": number | null,"combustivel": string,"cor": string,"created_at": string,"descricao": string,"destaque": boolean,"emissoes": number | null,"estado": string,"garantia_meses": number | null,"historico_manutencao": string | null,"id": string,"iva_dedutivel": boolean,"km": number,"livro_revisoes": boolean,"lugares": number,"marca": string,"mes": number,"modelo": string,"portas": number,"potencia": number | null,"preco": number,"preco_anterior": number | null,"publication": string,"published_at": string | null,"revision": number,"segmento": string,"slug": string,"updated_at": string,"versao": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ano": number,"caixa": string,"cilindrada"?: number | null,"combustivel": string,"cor": string,"created_at"?: string,"descricao"?: string,"destaque"?: boolean,"emissoes"?: number | null,"estado"?: string,"garantia_meses"?: number | null,"historico_manutencao"?: string | null,"id"?: string,"iva_dedutivel"?: boolean,"km": number,"livro_revisoes"?: boolean,"lugares": number,"marca": string,"mes": number,"modelo": string,"portas": number,"potencia"?: number | null,"preco": number,"preco_anterior"?: number | null,"publication"?: string,"published_at"?: string | null,"revision"?: number,"segmento": string,"slug": string,"updated_at"?: string,"versao"?: string
                  }
                  Update: {
                    "ano"?: number,"caixa"?: string,"cilindrada"?: number | null,"combustivel"?: string,"cor"?: string,"created_at"?: string,"descricao"?: string,"destaque"?: boolean,"emissoes"?: number | null,"estado"?: string,"garantia_meses"?: number | null,"historico_manutencao"?: string | null,"id"?: string,"iva_dedutivel"?: boolean,"km"?: number,"livro_revisoes"?: boolean,"lugares"?: number,"marca"?: string,"mes"?: number,"modelo"?: string,"portas"?: number,"potencia"?: number | null,"preco"?: number,"preco_anterior"?: number | null,"publication"?: string,"published_at"?: string | null,"revision"?: number,"segmento"?: string,"slug"?: string,"updated_at"?: string,"versao"?: string
                  }
                  Relationships: [

                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "activity_actor_name":
{ Args: { "activity": Omit<Database["public"]['Tables']["vehicle_activity"]['Row'], Database["public"]['Tables']["vehicle_activity"]['ComputedFields']> }; Returns: string
                           },
"crm_accept_request":
{ Args: { "p_allow_shared": boolean,"p_contact_id": string,"p_opportunity_id": string,"p_request_id": string }; Returns: Json
                           },
"crm_create_manual":
{ Args: { "p_allow_shared": boolean,"p_email": string,"p_name": string,"p_operation_id": string,"p_origin": string,"p_phone": string,"p_vehicle_id": string }; Returns: Json
                           },
"crm_create_opportunity":
{ Args: { "p_allow_equivalent": boolean,"p_contact_id": string,"p_operation_id": string,"p_origin": string,"p_owner_id": string,"p_vehicle_id": string }; Returns: string
                           },
"crm_create_task":
{ Args: { "p_assignee_id": string,"p_due_at": string,"p_expected_revision": number,"p_kind": string,"p_operation_id": string,"p_opportunity_id": string,"p_title": string }; Returns: string
                           },
"crm_edit_contact":
{ Args: { "p_allow_shared": boolean,"p_contact_id": string,"p_email": string,"p_expected_revision": number,"p_name": string,"p_phone": string }; Returns: number
                           },
"crm_edit_opportunity":
{ Args: { "p_expected_revision": number,"p_opportunity_id": string,"p_owner_id": string,"p_vehicle_id": string }; Returns: number
                           },
"crm_edit_task":
{ Args: { "p_assignee_id": string,"p_due_at": string,"p_expected_revision": number,"p_task_id": string,"p_title": string }; Returns: number
                           },
"crm_eligible_assignees":
{ Args: { "p_after"?: string,"p_ids"?: string[],"p_limit"?: number }; Returns: { id: string; name: string }[]
                           },
"crm_find_contacts":
{ Args: { "p_email": string,"p_phone": string }; Returns: Json
                           },
"crm_mfa_attempt":
{ Args: { "p_operation": string }; Returns: boolean
                           },
"crm_mfa_finish":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"crm_mfa_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"crm_record_interaction":
{ Args: { "p_body": string,"p_direction": string,"p_expected_revision": number,"p_kind": string,"p_occurred_at": string,"p_operation_id": string,"p_opportunity_id": string,"p_outcome": string }; Returns: Json
                           },
"crm_reject_request":
{ Args: { "p_request_id": string }; Returns: string
                           },
"crm_resolve_task":
{ Args: { "p_expected_revision": number,"p_status": string,"p_task_id": string }; Returns: number
                           },
"crm_transition_opportunity":
{ Args: { "p_confirm_won": boolean,"p_expected_revision": number,"p_loss_reason": string,"p_opportunity_id": string,"p_stage": string }; Returns: number
                           },
"crm_update_test_drive":
{ Args: { "p_expected_revision": number,"p_request_id": string,"p_scheduled_at": string,"p_status": string }; Returns: number
                           },
"inventory_totals":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"is_catalog_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"photo_cancel":
{ Args: { "p_operation": string }; Returns: Json
                           },
"photo_claim":
{ Args: { "p_operation": string }; Returns: Json
                           },
"photo_cleanup_claim":
{ Args: { "p_claim": string }; Returns: Json
                           },
"photo_cleanup_finish":
{ Args: { "p_claim": string,"p_failed": boolean,"p_lease": string }; Returns: Json
                           },
"photo_cleanup_request":
{ Args: { "p_bucket": string,"p_path": string }; Returns: Json
                           },
"photo_edit_gallery":
{ Args: { "p_items": Json,"p_revision": number,"p_vehicle": string }; Returns: number
                           },
"photo_fail":
{ Args: { "p_generation": number,"p_operation": string,"p_reason": string }; Returns: Json
                           },
"photo_finish":
{ Args: { "p_generation": number,"p_manifest": Json,"p_operation": string }; Returns: Json
                           },
"photo_reconcile":
{ Args: { "p_after"?: string,"p_cleanup_after"?: string,"p_limit": number,"p_missing_after"?: string,"p_operations_after"?: string }; Returns: Json
                           },
"photo_remove":
{ Args: { "p_action": string,"p_image": string,"p_revision": number,"p_vehicle": string }; Returns: number
                           },
"photo_request":
{ Args: { "p_image"?: string,"p_kind": string,"p_operation": string,"p_revision": number,"p_vehicle": string }; Returns: Json
                           },
"photo_start":
{ Args: { "p_operation": string,"p_revision": number }; Returns: Json
                           },
"photo_status":
{ Args: { "p_operation": string }; Returns: Json
                           },
"save_vehicle":
{ Args: { "equipment": (string)[],"fields": Json,"revision": string,"target": string }; Returns: string
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {

          }
        }
} as const
