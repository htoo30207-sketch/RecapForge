
import { useState } from 'react';
import { MYANMAR_VOICES } from '../../voice/TTSVoicePanel';
import { useVoiceProviderStatus } from '../../voice/useVoiceProviderStatus';

export interface CharacterMapping {
  id: string;
  originalName: string;
  burmeseName: string;
  gender: 'male' | 'female' | 'unknown';
  voice: string;
  notes: string;
}

interface CharacterMappingPanelProps {
  onMappingsChange?: (mappings: CharacterMapping[]) => void;
}

const createCharacter = (): CharacterMapping => ({
  id: crypto.randomUUID(),
  originalName: '',
  burmeseName: '',
  gender: 'unknown',
  voice: 'my-MM-ThihaNeural',
  notes: '',
});

export default function CharacterMappingPanel({
  onMappingsChange,
}: CharacterMappingPanelProps) {
  const { loaded: voiceStatusLoaded, isVoiceAvailable } = useVoiceProviderStatus();
  const [characters, setCharacters] = useState<CharacterMapping[]>([
    {
      id: 'character-1',
      originalName: '',
      burmeseName: '',
      gender: 'unknown',
      voice: 'my-MM-ThihaNeural',
      notes: '',
    },
  ]);

  const updateCharacters = (updated: CharacterMapping[]) => {
    setCharacters(updated);
    onMappingsChange?.(updated);
  };

  const updateCharacter = (
    id: string,
    field: keyof CharacterMapping,
    value: string
  ) => {
    updateCharacters(
      characters.map((character) =>
        character.id === id
          ? { ...character, [field]: value }
          : character
      )
    );
  };

  const addCharacter = () => {
    updateCharacters([...characters, createCharacter()]);
  };

  const removeCharacter = (id: string) => {
    updateCharacters(
      characters.filter((character) => character.id !== id)
    );
  };

  const exportMappings = () => {
    const data = JSON.stringify(characters, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = 'character-mappings.json';
    link.click();

    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-5 rounded-2xl border border-white/10 bg-[#11111b] p-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Character Mapping</h2>
          <p className="mt-1 text-sm text-gray-400">
            ဇာတ်ကောင်အမည်နှင့် မြန်မာအသံကို ချိတ်ဆက်ပါ။
          </p>
        </div>

        <span className="rounded-full bg-purple-500/15 px-3 py-1 text-xs text-purple-300">
          {characters.length} Characters
        </span>
      </div>

      <div className="space-y-4">
        {characters.map((character, index) => (
          <div
            key={character.id}
            className="space-y-4 rounded-xl border border-white/10 bg-white/5 p-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">
                Character {index + 1}
              </h3>

              <button
                type="button"
                onClick={() => removeCharacter(character.id)}
                className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-300"
              >
                ဖယ်ရှားရန်
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-xs text-gray-400">
                  Original Name
                </label>
                <input
                  value={character.originalName}
                  onChange={(event) =>
                    updateCharacter(
                      character.id,
                      'originalName',
                      event.target.value
                    )
                  }
                  placeholder="မူရင်းဇာတ်ကောင်အမည်"
                  className="w-full rounded-lg border border-white/10 bg-black/30 p-3 text-sm outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs text-gray-400">
                  Myanmar Name
                </label>
                <input
                  value={character.burmeseName}
                  onChange={(event) =>
                    updateCharacter(
                      character.id,
                      'burmeseName',
                      event.target.value
                    )
                  }
                  placeholder="မြန်မာအမည်"
                  className="w-full rounded-lg border border-white/10 bg-black/30 p-3 text-sm outline-none focus:border-purple-500"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-xs text-gray-400">
                  Character Gender
                </label>
                <select
                  value={character.gender}
                  onChange={(event) =>
                    updateCharacter(
                      character.id,
                      'gender',
                      event.target.value
                    )
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#191925] p-3 text-sm outline-none"
                >
                  <option value="unknown">မသတ်မှတ်ရသေး</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs text-gray-400">
                  Myanmar TTS Voice
                </label>
                <select
                  value={character.voice}
                  onChange={(event) =>
                    updateCharacter(
                      character.id,
                      'voice',
                      event.target.value
                    )
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#191925] p-3 text-sm outline-none"
                >
                  {MYANMAR_VOICES.map((voice) => (
                    <option key={voice.id} value={voice.id} disabled={!isVoiceAvailable(voice.id)}>
                      {voice.name} — {voice.character} · {voice.provider}{isVoiceAvailable(voice.id) ? '' : ' (Setup လိုအပ်)'}
                    </option>
                  ))}
                </select>
                {!voiceStatusLoaded && <p className="mt-1 text-xs text-gray-500">Voice Provider အခြေအနေ စစ်ဆေးနေပါတယ်။</p>}
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs text-gray-400">
                Character Notes
              </label>
              <textarea
                value={character.notes}
                onChange={(event) =>
                  updateCharacter(
                    character.id,
                    'notes',
                    event.target.value
                  )
                }
                rows={2}
                placeholder="ဇာတ်ကောင်အကြောင်း မှတ်ချက်..."
                className="w-full rounded-lg border border-white/10 bg-black/30 p-3 text-sm outline-none focus:border-purple-500"
              />
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={addCharacter}
          className="rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold hover:bg-purple-500"
        >
          + Add Character
        </button>

        <button
          type="button"
          onClick={exportMappings}
          className="rounded-xl border border-white/10 px-5 py-3 text-sm font-semibold hover:bg-white/5"
        >
          Export JSON
        </button>
      </div>

      <p className="text-xs leading-5 text-gray-500">
        မှတ်ချက်။ လက်ရှိမှာ Character Mapping အချက်အလက်တွေကို
        ပြင်ဆင်ခြင်းနှင့် JSON ထုတ်ယူခြင်းသာ ရရှိပါတယ်။ TTS ထဲတွင်
        ဇာတ်ကောင်အလိုက် အသံအလိုအလျောက်ပြောင်းရန် TTS Pipeline နှင့်
        ချိတ်ဆက်ရန် လိုအပ်ပါတယ်။
      </p>
    </section>
  );
}
