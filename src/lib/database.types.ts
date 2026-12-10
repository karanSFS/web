export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          created_at: string;
          email: string | null;
          first_name: string | null;
          full_name: string | null;
          github_url: string | null;
          headline: string | null;
          last_name: string | null;
          linkedin_url: string | null;
          location: string | null;
          phone: string | null;
          portfolio_url: string | null;
          updated_at: string;
          user_id: string;
          website_url: string | null;
          work_authorization: string | null;
          summary: string | null;
          skills: string[];
          avatar_path: string | null;
        };
        Insert: {
          created_at?: string;
          email?: string | null;
          first_name?: string | null;
          full_name?: string | null;
          github_url?: string | null;
          headline?: string | null;
          last_name?: string | null;
          linkedin_url?: string | null;
          location?: string | null;
          phone?: string | null;
          portfolio_url?: string | null;
          updated_at?: string;
          user_id: string;
          website_url?: string | null;
          work_authorization?: string | null;
          summary?: string | null;
          skills?: string[];
          avatar_path?: string | null;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          first_name?: string | null;
          full_name?: string | null;
          github_url?: string | null;
          headline?: string | null;
          last_name?: string | null;
          linkedin_url?: string | null;
          location?: string | null;
          phone?: string | null;
          portfolio_url?: string | null;
          updated_at?: string;
          user_id?: string;
          website_url?: string | null;
          work_authorization?: string | null;
          summary?: string | null;
          skills?: string[];
          avatar_path?: string | null;
        };
        Relationships: [];
      };
      work_experiences: {
        Row: {
          company: string;
          created_at: string;
          description: string | null;
          employment_type: string | null;
          end_date: string | null;
          highlights: string | null;
          id: string;
          is_current: boolean;
          location: string | null;
          start_date: string | null;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          company: string;
          created_at?: string;
          description?: string | null;
          employment_type?: string | null;
          end_date?: string | null;
          highlights?: string | null;
          id?: string;
          is_current?: boolean;
          location?: string | null;
          start_date?: string | null;
          title: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          company?: string;
          created_at?: string;
          description?: string | null;
          employment_type?: string | null;
          end_date?: string | null;
          highlights?: string | null;
          id?: string;
          is_current?: boolean;
          location?: string | null;
          start_date?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      education_entries: {
        Row: {
          created_at: string;
          degree: string | null;
          end_date: string | null;
          field_of_study: string | null;
          gpa: string | null;
          highlights: string | null;
          id: string;
          location: string | null;
          school: string;
          start_date: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          degree?: string | null;
          end_date?: string | null;
          field_of_study?: string | null;
          gpa?: string | null;
          highlights?: string | null;
          id?: string;
          location?: string | null;
          school: string;
          start_date?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          degree?: string | null;
          end_date?: string | null;
          field_of_study?: string | null;
          gpa?: string | null;
          highlights?: string | null;
          id?: string;
          location?: string | null;
          school?: string;
          start_date?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      projects: {
        Row: {
          achievements: string | null;
          approved_for_ai: boolean;
          challenges: string | null;
          contributions: string | null;
          created_at: string;
          end_date: string | null;
          id: string;
          name: string;
          role: string | null;
          solutions: string | null;
          start_date: string | null;
          summary: string | null;
          technologies: string[];
          updated_at: string;
          url: string | null;
          user_id: string;
        };
        Insert: {
          achievements?: string | null;
          approved_for_ai?: boolean;
          challenges?: string | null;
          contributions?: string | null;
          created_at?: string;
          end_date?: string | null;
          id?: string;
          name: string;
          role?: string | null;
          solutions?: string | null;
          start_date?: string | null;
          summary?: string | null;
          technologies?: string[];
          updated_at?: string;
          url?: string | null;
          user_id: string;
        };
        Update: {
          achievements?: string | null;
          approved_for_ai?: boolean;
          challenges?: string | null;
          contributions?: string | null;
          created_at?: string;
          end_date?: string | null;
          id?: string;
          name?: string;
          role?: string | null;
          solutions?: string | null;
          start_date?: string | null;
          summary?: string | null;
          technologies?: string[];
          updated_at?: string;
          url?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      saved_answers: {
        Row: {
          answer: string;
          category: AnswerCategory;
          created_at: string;
          id: string;
          project_id: string | null;
          question: string;
          starred: boolean;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          answer?: string;
          category?: AnswerCategory;
          created_at?: string;
          id?: string;
          project_id?: string | null;
          question: string;
          starred?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          answer?: string;
          category?: AnswerCategory;
          created_at?: string;
          id?: string;
          project_id?: string | null;
          question?: string;
          starred?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      user_settings: {
        Row: {
          allow_ai_drafting: boolean;
          answer_tone: AnswerTone;
          created_at: string;
          default_char_limit: number;
          include_contact_in_ai: boolean;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          allow_ai_drafting?: boolean;
          answer_tone?: AnswerTone;
          created_at?: string;
          default_char_limit?: number;
          include_contact_in_ai?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          allow_ai_drafting?: boolean;
          answer_tone?: AnswerTone;
          created_at?: string;
          default_char_limit?: number;
          include_contact_in_ai?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      resumes: {
        Row: {
          created_at: string;
          error_message: string | null;
          extracted: ResumeExtraction | null;
          file_name: string;
          file_path: string;
          id: string;
          size_bytes: number;
          status: ResumeStatus;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          error_message?: string | null;
          extracted?: ResumeExtraction | null;
          file_name: string;
          file_path: string;
          id?: string;
          size_bytes: number;
          status?: ResumeStatus;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          error_message?: string | null;
          extracted?: ResumeExtraction | null;
          file_name?: string;
          file_path?: string;
          id?: string;
          size_bytes?: number;
          status?: ResumeStatus;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      knowledge_chunks: {
        Row: {
          id: string;
          user_id: string;
          source_type: KnowledgeSource;
          source_id: string;
          chunk_index: number;
          title: string;
          content: string;
          content_hash: string;
          ai_allowed: boolean;
          embedding: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          source_type: KnowledgeSource;
          source_id: string;
          chunk_index?: number;
          title: string;
          content: string;
          content_hash: string;
          ai_allowed?: boolean;
          embedding: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          content?: string;
          content_hash?: string;
          ai_allowed?: boolean;
          embedding?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      extension_connections: {
        Row: {
          id: string;
          user_id: string;
          installation_id: string;
          browser: string;
          extension_version: string;
          last_seen_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          installation_id: string;
          browser?: string;
          extension_version: string;
          last_seen_at?: string;
        };
        Update: { browser?: string; extension_version?: string; last_seen_at?: string };
        Relationships: [];
      };
      ai_requests: {
        Row: { id: number; user_id: string; kind: AiRequestKind; created_at: string };
        Insert: { user_id: string; kind: AiRequestKind; created_at?: string };
        Update: Record<string, never>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      match_knowledge_chunks: {
        Args: {
          query_embedding: string;
          match_count?: number;
          min_similarity?: number;
          only_ai_allowed?: boolean;
        };
        Returns: Array<{
          id: string;
          source_type: KnowledgeSource;
          source_id: string;
          title: string;
          content: string;
          similarity: number;
        }>;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export type Profile = Database['public']['Tables']['profiles']['Row'];
export type WorkExperience = Database['public']['Tables']['work_experiences']['Row'];
export type EducationEntry = Database['public']['Tables']['education_entries']['Row'];
export type Project = Database['public']['Tables']['projects']['Row'];
export type AnswerCategory = 'technical' | 'achievement' | 'collaboration' | 'customer' | 'general';
export type SavedAnswer = Database['public']['Tables']['saved_answers']['Row'];
export type AnswerTone = 'professional' | 'friendly' | 'concise';
export type UserSettings = Database['public']['Tables']['user_settings']['Row'];
export type ResumeStatus = 'uploaded' | 'processing' | 'extracted' | 'failed';
export type ResumeSection = { heading: string; text: string };
export type ResumeExperience = {
  company: string;
  title: string;
  location: string | null;
  employment_type: string | null;
  start_date: string | null;
  end_date: string | null;
  is_current: boolean;
  description: string | null;
  highlights: string | null;
};

export type ResumeEducation = {
  school: string;
  degree: string | null;
  field_of_study: string | null;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  gpa: string | null;
  highlights: string | null;
};

export type ResumeProject = {
  name: string;
  role: string | null;
  summary: string | null;
  technologies: string[];
  url: string | null;
};

export type ResumeExtraction = {
  email: string | null;
  phone: string | null;
  links: { linkedin: string | null; github: string | null; website: string | null };
  skills: string[];
  sections: ResumeSection[];
  pages: number;
  characters: number;
  fullName?: string | null;
  headline?: string | null;
  location?: string | null;
  summary?: string | null;
  experiences?: ResumeExperience[];
  education?: ResumeEducation[];
  projects?: ResumeProject[];
};
export type Resume = Database['public']['Tables']['resumes']['Row'];
export type KnowledgeSource = 'project' | 'answer' | 'experience' | 'education' | 'resume' | 'profile';
export type AiRequestKind = 'draft' | 'shorten' | 'rewrite';
export type ExtensionConnection = Database['public']['Tables']['extension_connections']['Row'];
