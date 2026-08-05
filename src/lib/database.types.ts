export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type TableDefinition<Row, Insert, Update> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: never[];
};

type BaseTimestamps = {
  created_at: string;
  updated_at: string;
};

export type ImportJobStatus = "queued" | "running" | "succeeded" | "failed";
export const OPPORTUNITY_STATUSES = [
  "new",
  "needs_review",
  "contact_research",
  "outreach_ready",
  "outreach_sent",
  "meeting_requested",
  "meeting_booked",
  "proposal_requested",
  "proposal_drafted",
  "submitted",
  "won",
  "lost",
  "dormant",
] as const;
export type OpportunityStatus = (typeof OPPORTUNITY_STATUSES)[number];

export type Database = {
  public: {
    Tables: {
      import_jobs: TableDefinition<
        {
          id: string;
          source: string;
          status: ImportJobStatus;
          request_xml: string | null;
          response_record_count: number | null;
          records_from: number | null;
          max_records: number | null;
          fiscal_year: string | null;
          status_filter: string | null;
          category_filter: string | null;
          started_at: string | null;
          finished_at: string | null;
          error_message: string | null;
          created_at: string;
        },
        {
          id?: string;
          source?: string;
          status: ImportJobStatus;
          request_xml?: string | null;
          response_record_count?: number | null;
          records_from?: number | null;
          max_records?: number | null;
          fiscal_year?: string | null;
          status_filter?: string | null;
          category_filter?: string | null;
          started_at?: string | null;
          finished_at?: string | null;
          error_message?: string | null;
          created_at?: string;
        },
        {
          source?: string;
          status?: ImportJobStatus;
          request_xml?: string | null;
          response_record_count?: number | null;
          records_from?: number | null;
          max_records?: number | null;
          fiscal_year?: string | null;
          status_filter?: string | null;
          category_filter?: string | null;
          started_at?: string | null;
          finished_at?: string | null;
          error_message?: string | null;
        }
      >;
      vendors: TableDefinition<
        {
          id: string;
          normalized_name: string;
          display_name: string;
          mwbe_category: string | null;
          woman_owned_business: string | null;
          emerging_business: string | null;
          first_seen_at: string;
          last_seen_at: string;
          notes: string | null;
        } & BaseTimestamps,
        {
          id?: string;
          normalized_name: string;
          display_name: string;
          mwbe_category?: string | null;
          woman_owned_business?: string | null;
          emerging_business?: string | null;
          first_seen_at?: string;
          last_seen_at?: string;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          normalized_name?: string;
          display_name?: string;
          mwbe_category?: string | null;
          woman_owned_business?: string | null;
          emerging_business?: string | null;
          first_seen_at?: string;
          last_seen_at?: string;
          notes?: string | null;
          updated_at?: string;
        }
      >;
      contracts: TableDefinition<
        {
          id: string;
          source_contract_id: string;
          source_contract_version: string | null;
          parent_contract_id: string | null;
          document_code: string | null;
          prime_vendor_id: string | null;
          prime_vendor_name: string;
          contracting_agency: string | null;
          purpose: string | null;
          expense_category: string | null;
          award_method: string | null;
          contract_type: string | null;
          industry: string | null;
          contract_class: string | null;
          current_amount: number | null;
          original_amount: number | null;
          spent_to_date: number | null;
          start_date: string | null;
          end_date: string | null;
          registration_date: string | null;
          received_date: string | null;
          fiscal_year: string | null;
          status: string;
          category: string;
          includes_subvendors: boolean;
          raw_record: Json;
          source_hash: string;
          first_seen_at: string;
          last_seen_at: string;
        } & BaseTimestamps,
        {
          id?: string;
          source_contract_id: string;
          source_contract_version?: string | null;
          parent_contract_id?: string | null;
          document_code?: string | null;
          prime_vendor_id?: string | null;
          prime_vendor_name: string;
          contracting_agency?: string | null;
          purpose?: string | null;
          expense_category?: string | null;
          award_method?: string | null;
          contract_type?: string | null;
          industry?: string | null;
          contract_class?: string | null;
          current_amount?: number | null;
          original_amount?: number | null;
          spent_to_date?: number | null;
          start_date?: string | null;
          end_date?: string | null;
          registration_date?: string | null;
          received_date?: string | null;
          fiscal_year?: string | null;
          status: string;
          category: string;
          includes_subvendors?: boolean;
          raw_record: Json;
          source_hash: string;
          first_seen_at?: string;
          last_seen_at?: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          source_contract_version?: string | null;
          parent_contract_id?: string | null;
          document_code?: string | null;
          prime_vendor_id?: string | null;
          prime_vendor_name?: string;
          contracting_agency?: string | null;
          purpose?: string | null;
          expense_category?: string | null;
          award_method?: string | null;
          contract_type?: string | null;
          industry?: string | null;
          contract_class?: string | null;
          current_amount?: number | null;
          original_amount?: number | null;
          spent_to_date?: number | null;
          start_date?: string | null;
          end_date?: string | null;
          registration_date?: string | null;
          received_date?: string | null;
          fiscal_year?: string | null;
          status?: string;
          category?: string;
          includes_subvendors?: boolean;
          raw_record?: Json;
          last_seen_at?: string;
          updated_at?: string;
        }
      >;
      subcontracts: TableDefinition<
        {
          id: string;
          contract_id: string | null;
          prime_vendor_id: string | null;
          sub_vendor_id: string | null;
          sub_vendor_name: string;
          sub_contract_reference_id: string | null;
          sub_contract_status: string | null;
          sub_contract_purpose: string | null;
          sub_contract_industry: string | null;
          sub_contract_current_amount: number | null;
          sub_contract_original_amount: number | null;
          sub_vendor_paid_to_date: number | null;
          sub_contract_start_date: string | null;
          sub_contract_end_date: string | null;
          sub_contract_registration_date: string | null;
          raw_record: Json;
          source_hash: string;
        } & BaseTimestamps,
        {
          id?: string;
          contract_id?: string | null;
          prime_vendor_id?: string | null;
          sub_vendor_id?: string | null;
          sub_vendor_name: string;
          sub_contract_reference_id?: string | null;
          sub_contract_status?: string | null;
          sub_contract_purpose?: string | null;
          sub_contract_industry?: string | null;
          sub_contract_current_amount?: number | null;
          sub_contract_original_amount?: number | null;
          sub_vendor_paid_to_date?: number | null;
          sub_contract_start_date?: string | null;
          sub_contract_end_date?: string | null;
          sub_contract_registration_date?: string | null;
          raw_record: Json;
          source_hash: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          contract_id?: string | null;
          prime_vendor_id?: string | null;
          sub_vendor_id?: string | null;
          sub_vendor_name?: string;
          sub_contract_reference_id?: string | null;
          sub_contract_status?: string | null;
          sub_contract_purpose?: string | null;
          sub_contract_industry?: string | null;
          sub_contract_current_amount?: number | null;
          sub_contract_original_amount?: number | null;
          sub_vendor_paid_to_date?: number | null;
          sub_contract_start_date?: string | null;
          sub_contract_end_date?: string | null;
          sub_contract_registration_date?: string | null;
          raw_record?: Json;
          updated_at?: string;
        }
      >;
      opportunities: TableDefinition<
        {
          id: string;
          contract_id: string | null;
          prime_vendor_id: string | null;
          opportunity_type: string;
          status: OpportunityStatus;
          fit_score: number;
          food_probability: number;
          expiration_stage: string;
          days_until_end: number | null;
          evidence: Json;
          recommended_action: string | null;
          recommended_target_role: string | null;
          priority: string;
          owner: string | null;
          next_step_date: string | null;
        } & BaseTimestamps,
        {
          id?: string;
          contract_id?: string | null;
          prime_vendor_id?: string | null;
          opportunity_type: string;
          status?: OpportunityStatus;
          fit_score?: number;
          food_probability?: number;
          expiration_stage: string;
          days_until_end?: number | null;
          evidence?: Json;
          recommended_action?: string | null;
          recommended_target_role?: string | null;
          priority?: string;
          owner?: string | null;
          next_step_date?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          contract_id?: string | null;
          prime_vendor_id?: string | null;
          opportunity_type?: string;
          status?: OpportunityStatus;
          fit_score?: number;
          food_probability?: number;
          expiration_stage?: string;
          days_until_end?: number | null;
          evidence?: Json;
          recommended_action?: string | null;
          recommended_target_role?: string | null;
          priority?: string;
          owner?: string | null;
          next_step_date?: string | null;
          updated_at?: string;
        }
      >;
      manual_contacts: TableDefinition<
        {
          id: string;
          vendor_id: string | null;
          name: string;
          title: string | null;
          email: string | null;
          phone: string | null;
          source_note: string | null;
          is_primary: boolean;
        } & BaseTimestamps,
        {
          id?: string;
          vendor_id?: string | null;
          name: string;
          title?: string | null;
          email?: string | null;
          phone?: string | null;
          source_note?: string | null;
          is_primary?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        {
          name?: string;
          title?: string | null;
          email?: string | null;
          phone?: string | null;
          source_note?: string | null;
          is_primary?: boolean;
          updated_at?: string;
        }
      >;
      outreach_packets: TableDefinition<
        {
          id: string;
          opportunity_id: string | null;
          contact_id: string | null;
          subject: string;
          short_email: string;
          long_email: string;
          call_script: string;
          capability_note: string;
          evidence_summary: string;
          status: string;
        } & BaseTimestamps,
        {
          id?: string;
          opportunity_id?: string | null;
          contact_id?: string | null;
          subject: string;
          short_email: string;
          long_email: string;
          call_script: string;
          capability_note: string;
          evidence_summary: string;
          status?: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          contact_id?: string | null;
          subject?: string;
          short_email?: string;
          long_email?: string;
          call_script?: string;
          capability_note?: string;
          evidence_summary?: string;
          status?: string;
          updated_at?: string;
        }
      >;
      proposal_packets: TableDefinition<
        {
          id: string;
          opportunity_id: string | null;
          title: string;
          executive_summary: string;
          compliance_outline: string;
          technical_approach: string;
          pricing_assumptions: string;
          attachment_checklist: string;
          status: string;
        } & BaseTimestamps,
        {
          id?: string;
          opportunity_id?: string | null;
          title: string;
          executive_summary: string;
          compliance_outline: string;
          technical_approach: string;
          pricing_assumptions: string;
          attachment_checklist: string;
          status?: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          title?: string;
          executive_summary?: string;
          compliance_outline?: string;
          technical_approach?: string;
          pricing_assumptions?: string;
          attachment_checklist?: string;
          status?: string;
          updated_at?: string;
        }
      >;
      agent_runs: TableDefinition<
        {
          id: string;
          agent_name: string;
          status: string;
          input: Json;
          output: Json;
          error_message: string | null;
          started_at: string;
          finished_at: string | null;
        },
        {
          id?: string;
          agent_name: string;
          status: string;
          input?: Json;
          output?: Json;
          error_message?: string | null;
          started_at?: string;
          finished_at?: string | null;
        },
        {
          status?: string;
          output?: Json;
          error_message?: string | null;
          finished_at?: string | null;
        }
      >;
      settings: TableDefinition<
        {
          key: string;
          value: Json;
          updated_at: string;
        },
        {
          key: string;
          value: Json;
          updated_at?: string;
        },
        {
          value?: Json;
          updated_at?: string;
        }
      >;
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
