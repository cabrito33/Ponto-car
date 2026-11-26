
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {

  "public": {
          Tables: {
            "features": {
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
                    "actor": string | null,"following": Json | null,"id": string,"occurred_at": string,"operation": string,"previous": Json | null,"vehicle_id": string,"activity_actor_name": string | null
                  }
                  ComputedFields: "activity_actor_name"
                  Insert: {
                    "actor"?: string | null,"following"?: Json | null,"id"?: string,"occurred_at"?: string,"operation": string,"previous"?: Json | null,"vehicle_id": string
                  }
                  Update: {
                    "actor"?: string | null,"following"?: Json | null,"id"?: string,"occurred_at"?: string,"operation"?: string,"previous"?: Json | null,"vehicle_id"?: string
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
                    "alt": string,"bucket": string,"created_at": string,"id": string,"is_primary": boolean,"object_path": string,"position": number,"vehicle_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alt": string,"bucket"?: string,"created_at"?: string,"id"?: string,"is_primary"?: boolean,"object_path": string,"position"?: number,"vehicle_id": string
                  }
                  Update: {
                    "alt"?: string,"bucket"?: string,"created_at"?: string,"id"?: string,"is_primary"?: boolean,"object_path"?: string,"position"?: number,"vehicle_id"?: string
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
"inventory_totals":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"is_catalog_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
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
