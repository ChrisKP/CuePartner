import type { Script } from '../types/script';

export function createDemoScripts(): Script[] {
  const now = Date.now();

  const dutchDemo: Script = {
    id: 'demo-de-overdracht',
    title: 'De Overdracht',
    language: 'nl-NL',
    createdAt: now - 1000,
    updatedAt: now - 1000,
    characters: [
      {
        id: 'CHRIS',
        name: 'CHRIS',
        isMyRole: true,
        stability: 0.5,
        style: 0.25,
        webSpeechRate: 1.0,
        webSpeechPitch: 1.0,
      },
      {
        id: 'SANNE',
        name: 'SANNE',
        isMyRole: false,
        stability: 0.48,
        style: 0.35,
        webSpeechRate: 1.0,
        webSpeechPitch: 1.05,
      },
    ],
    settings: {
      readStageDirections: false,
      performAudioTags: true,
      prioritizeRecordedAudio: true,
      readerEngine: 'elevenlabs',
    },
    lines: [
      {
        id: 'nl-1',
        type: 'heading',
        text: 'INT. PARKEERGARAGE - NACHT',
      },
      {
        id: 'nl-2',
        type: 'dialogue',
        characterId: 'SANNE',
        text: '(fluisterend) Ben je alleen gekomen?',
      },
      {
        id: 'nl-3',
        type: 'dialogue',
        characterId: 'CHRIS',
        text: 'Ja. (kijkt over haar schouder) Ik heb mijn telefoon in de auto gelaten, precies zoals je vroeg.',
      },
      {
        id: 'nl-4',
        type: 'dialogue',
        characterId: 'SANNE',
        text: '(zucht) Mooi. Want als ze doorhebben dat die map hier ligt, hebben we allebei een groot probleem.',
      },
      {
        id: 'nl-5',
        type: 'dialogue',
        characterId: 'CHRIS',
        text: 'Laat me gewoon zien wat erin zit. Ik wil niet langer blind tekenen.',
      },
      {
        id: 'nl-6',
        type: 'dialogue',
        characterId: 'SANNE',
        text: '(sarcastisch) Oh, natuurlijk. Nu wil je ineens de nette ambtenaar uithangen?',
      },
      {
        id: 'nl-7',
        type: 'direction',
        text: '[Een auto rijdt langzaam voorbij op het bovendek. Koplampen schuiven over het beton.]',
      },
      {
        id: 'nl-8',
        type: 'dialogue',
        characterId: 'CHRIS',
        text: '(zachtjes) Hou je adem in. Wacht tot hij weg is.',
      },
      {
        id: 'nl-9',
        type: 'dialogue',
        characterId: 'SANNE',
        text: '(aarzelend) Ik denk dat ze het kantoor vanochtend al hebben doorzocht. Mijn pas werkte niet meer.',
      },
      {
        id: 'nl-10',
        type: 'dialogue',
        characterId: 'CHRIS',
        text: 'Waarom heb je me dat niet eerder gezegd?',
      },
      {
        id: 'nl-11',
        type: 'dialogue',
        characterId: 'SANNE',
        text: '(pauze) Omdat ik niet zeker wist aan welke kant jij stond. (loopt naar het raam)',
      },
      {
        id: 'nl-12',
        type: 'dialogue',
        characterId: 'CHRIS',
        text: 'Kijk me aan, Sanne. Als ik je nu niet vertrouwde, stond ik hier niet om twee uur in de nacht.',
      },
      {
        id: 'nl-13',
        type: 'dialogue',
        characterId: 'SANNE',
        text: '(fluistert) Goed. Neem de blauwe envelop. Lees bladzijde vier zodra je thuis bent. En zeg tegen niemand dat we elkaar hebben gesproken.',
      },
      {
        id: 'nl-14',
        type: 'dialogue',
        characterId: 'CHRIS',
        text: 'Ik bel je morgen zodra ik weet wat we moeten doen.',
      },
    ],
  };

  const englishDemo: Script = {
    id: 'demo-exit-interview',
    title: 'Exit Interview',
    language: 'en-US',
    createdAt: now - 2000,
    updatedAt: now - 2000,
    characters: [
      {
        id: 'ALEX',
        name: 'ALEX',
        isMyRole: true,
        stability: 0.5,
        style: 0.2,
        webSpeechRate: 1.0,
        webSpeechPitch: 1.0,
      },
      {
        id: 'MORGAN',
        name: 'MORGAN',
        isMyRole: false,
        stability: 0.5,
        style: 0.3,
        webSpeechRate: 1.0,
        webSpeechPitch: 0.95,
      },
    ],
    settings: {
      readStageDirections: false,
      performAudioTags: true,
      prioritizeRecordedAudio: true,
      readerEngine: 'elevenlabs',
    },
    lines: [
      {
        id: 'en-1',
        type: 'heading',
        text: 'INT. GLASS CONFERENCE ROOM - LATE AFTERNOON',
      },
      {
        id: 'en-2',
        type: 'dialogue',
        characterId: 'MORGAN',
        text: '(clears throat) For the record, HR just wants to understand your reasons for resigning.',
      },
      {
        id: 'en-3',
        type: 'dialogue',
        characterId: 'ALEX',
        text: 'Sure. Because we both know the email I sent Tuesday has nothing to do with it.',
      },
      {
        id: 'en-4',
        type: 'dialogue',
        characterId: 'MORGAN',
        text: '(laughs) You always did like making these meetings dramatic.',
      },
      {
        id: 'en-5',
        type: 'dialogue',
        characterId: 'ALEX',
        text: 'It is not drama, Morgan. The numbers in the Q3 deck were wrong and you signed off on them anyway.',
      },
      {
        id: 'en-6',
        type: 'dialogue',
        characterId: 'MORGAN',
        text: '(slides a folder across the table) (quietly) Keep your voice down. The interns are sitting right outside that glass.',
      },
      {
        id: 'en-7',
        type: 'direction',
        text: '[Silence hangs in the room as the AC clicks off.]',
      },
      {
        id: 'en-8',
        type: 'dialogue',
        characterId: 'ALEX',
        text: 'Look, I am not trying to burn the place down. I just do not want my name on it.',
      },
      {
        id: 'en-9',
        type: 'dialogue',
        characterId: 'MORGAN',
        text: '(sighs) Listen to me. Sign the standard severance packet and you keep your equity. (stands up) Or walk out now and lose two years of work.',
      },
      {
        id: 'en-10',
        type: 'dialogue',
        characterId: 'ALEX',
        text: '(beat) You really think that is the only choice I have?',
      },
      {
        id: 'en-11',
        type: 'dialogue',
        characterId: 'MORGAN',
        text: '(sarcastically) Please, enlighten me. Who is going to return your calls once legal finishes sending letters?',
      },
      {
        id: 'en-12',
        type: 'dialogue',
        characterId: 'ALEX',
        text: 'Probably the board member who asked me for the raw spreadsheet an hour ago.',
      },
      {
        id: 'en-13',
        type: 'dialogue',
        characterId: 'MORGAN',
        text: '(hesitantly) You did not actually send it to her, did you?',
      },
      {
        id: 'en-14',
        type: 'dialogue',
        characterId: 'ALEX',
        text: 'Relax. I gave her until five o’clock to ask me in person.',
      },
    ],
  };

  return [dutchDemo, englishDemo];
}
