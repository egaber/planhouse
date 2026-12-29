const elevations={
  styles:'M2 5h8v16H2zM10 6l6-3 6 12-12 6M19 9h7v12H10M6 17v1',
  stone:'M2 4h24v16H2zM2 9.300h24M2 14.700h24M10 4v5.300M19 4v5.300M6 9.300v5.400M15 9.300v5.400M22 9.300v5.400M11 14.700V20M19 14.700V20',
  kitchen:'M2 11h24v11H2zM10 11v11m8-11v11M2 16.5h8M6 11V6a2 2 0 0 1 4 0v1m6-4h10v5H16z',
  living:'M5 11V7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v4M14 4v10M3 10a2 2 0 0 1 2 2v4h18v-4a2 2 0 0 1 4 0v5a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3v-5a2 2 0 0 1 2-2M5 20v2m18-2v2',
  dining:'M14 2v3m-5 4a5 4 0 0 1 10 0zM7 13h14m-7 0v9m-4 0h8M2 10v12m0-5h6v5m18-12v12m0-5h-6v5',
  entry:'M3 22h22M6 22V3h16v19M9 22V11a5 5 0 0 1 10 0v11m-3-7v2',
  parking:'M3 18V12l2-2 2-6h14l2 6 2 2v6H3zM5 10h18M5 18v3h4v-3m10 0v3h4v-3M6 13l3 1m13-1-3 1m-7 1h4M2 9l3 1m18 0 3-1',
  garden:'M2 22h24M8 22v-7M8 15a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9zM15 13v9M25 13v9M15 17c1.700-1.300 3.300-1.300 5 0s3.300 1.300 5 0',
  stairs:'M2 22h6v-5h6v-5h6V7h6M3 15 19 2h6M5 13.5V22m12-18v8',
  heights:'M2 2h24M2 22h24M3 22V7h13v15M9.5 7v15M22 5v14M19 8l3-3 3 3M19 16l3 3 3-3',
  roof:'M2 13 14 4l12 9M5 11v11h18V11M9 9.500 14 13l5-3.500M14 13v9',
  pergola:'M2 7h24M5 7v15M23 7v15M2 4h24M6 2v4m8-4v4m8-4v4M5 13l6-6m12 6-6-6M2 22h24',
};
export type RoomTool=keyof typeof elevations;
export const RoomIcon=({room}:{room:RoomTool})=>
  <svg viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={elevations[room]}/>
  </svg>;
export const LevelIcon=()=><svg viewBox="0 0 32 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true">
  <path d="M2 10 16 3 30 10 16 17Z"/><path d="M2 10v4l14 7 14-7v-4m-14 7v4"/>
</svg>;