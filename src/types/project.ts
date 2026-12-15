
export type ProjectStatus =
  | 'draft'
  | 'processing'
  | 'completed'
  | 'failed';

export interface RecapProject {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
  videoName?: string;
  videoSize?: number;
  videoDuration?: number;
  videoType?: string;
  thumbnail?: string;
}

export interface ProjectHistoryItem {
  id: string;
  projectId: string;
  projectName: string;
  action: string;
  createdAt: string;
}

export interface CreateProjectInput {
  name: string;
  description?: string;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string;
  status?: ProjectStatus;
}

// ==========================================
// RECAPFORGE SCRIPT WORKFLOW
// ==========================================

export type OriginalSourceType =
  | 'subtitle'
  | 'dialogue'
  | 'on_screen_text'
  | 'mixed';

export type ScriptStyle =
  | 'Storytelling Style'
  | 'Direct Narration Style'
  | 'Action Style'
  | 'Emotional Style'
  | 'Mystery & Suspense Style'
  | 'Comedy Style'
  | 'Epic Fantasy Style'
  | 'Revenge & Dark Style'
  | 'Fast-Paced TikTok Style'
  | 'Movie Recap Style'
  | 'Story Recap Style';

export type VoiceTone =
  | 'Natural'
  | 'Deep'
  | 'Sad'
  | 'Angry';

export interface OriginalScriptScene {
  sceneId: string;
  start: number;
  end: number;

  // Clearly verified original text only.
  // Never translate, rewrite, correct, or summarize.
  originalText: string;

  sourceType: OriginalSourceType;

  // Only verified source content is accepted.
  verified: true;
}

export interface BurmeseScriptScene {
  sceneId: string;
  start: number;
  end: number;

  // ChatGPT Burmese translation only.
  // Must remain separate from originalText.
  burmeseText: string;

  scriptStyle: ScriptStyle;
  voiceTone: VoiceTone;
}

export interface ImportedScriptDocument {
  id: string;
  projectId: string;
  projectName: string;

  originalLanguage: string;

  originalScenes: OriginalScriptScene[];
  burmeseScenes: BurmeseScriptScene[];

  createdAt: string;
  updatedAt: string;
}

export interface OpeningHook {
  id: string;
  projectId: string;
  text: string;
  scriptStyle: ScriptStyle;
  voiceTone: VoiceTone;
  createdAt: string;
}

export interface SceneVoiceover {
  id: string;
  projectId: string;
  sceneId: string;

  audioFileName: string;
  audioData?: Blob;

  voiceProvider: string;
  voiceName: string;

  speed: number;
  startOffset: number;
  duration: number;

  createdAt: string;
}

export interface ScriptImportPayload {
  projectId: string;
  originalLanguage: string;
  originalScenes: OriginalScriptScene[];
  burmeseScenes: BurmeseScriptScene[];
}

export interface ScriptValidationResult {
  valid: boolean;
  errors: string[];
}

// ==========================================
// SCRIPT IMPORT VALIDATION
// ==========================================

export function validateScriptImport(
  payload: ScriptImportPayload
): ScriptValidationResult {
  const errors: string[] = [];

  if (!payload.projectId.trim()) {
    errors.push('Project ID is required.');
  }

  if (!payload.originalLanguage.trim()) {
    errors.push('Original language is required.');
  }

  if (payload.originalScenes.length === 0) {
    errors.push('No verified original scenes were provided.');
  }

  const originalIds = new Set<string>();

  for (const scene of payload.originalScenes) {
    if (!scene.sceneId.trim()) {
      errors.push('Original scene is missing its Scene ID.');
      continue;
    }

    if (originalIds.has(scene.sceneId)) {
      errors.push(`Duplicate original Scene ID: ${scene.sceneId}`);
    }

    originalIds.add(scene.sceneId);

    if (!scene.originalText.trim()) {
      errors.push(`Empty original text in scene ${scene.sceneId}.`);
    }

    if (scene.verified !== true) {
      errors.push(`Unverified original scene: ${scene.sceneId}`);
    }

    if (
      !Number.isFinite(scene.start) ||
      !Number.isFinite(scene.end) ||
      scene.start < 0 ||
      scene.end <= scene.start
    ) {
      errors.push(`Invalid timestamps in scene ${scene.sceneId}.`);
    }
  }

  const burmeseIds = new Set<string>();

  for (const scene of payload.burmeseScenes) {
    if (!scene.sceneId.trim()) {
      errors.push('Burmese scene is missing its Scene ID.');
      continue;
    }

    if (burmeseIds.has(scene.sceneId)) {
      errors.push(`Duplicate Burmese Scene ID: ${scene.sceneId}`);
    }

    burmeseIds.add(scene.sceneId);

    if (!originalIds.has(scene.sceneId)) {
      errors.push(
        `No matching original scene for ${scene.sceneId}.`
      );
    }

    if (!scene.burmeseText.trim()) {
      errors.push(`Empty Burmese translation in scene ${scene.sceneId}.`);
    }

    if (
      !Number.isFinite(scene.start) ||
      !Number.isFinite(scene.end) ||
      scene.start < 0 ||
      scene.end <= scene.start
    ) {
      errors.push(`Invalid Burmese timestamps in scene ${scene.sceneId}.`);
    }

    const original = payload.originalScenes.find(
      item => item.sceneId === scene.sceneId
    );

    if (
      original &&
      (original.start !== scene.start ||
        original.end !== scene.end)
    ) {
      errors.push(`Timestamp mismatch in scene ${scene.sceneId}.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

