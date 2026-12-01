export const artBoardHeroCardPaths = [
  { x: "-44vw", y: "-34vh", mobileX: "-49vw", mobileY: "-35vh", rotate: "-8deg" },
  { x: "42vw", y: "-32vh", mobileX: "49vw", mobileY: "-30vh", rotate: "6deg" },
  { x: "-39vw", y: "22vh", mobileX: "-48vw", mobileY: "28vh", rotate: "-5deg" },
  { x: "40vw", y: "24vh", mobileX: "49vw", mobileY: "26vh", rotate: "8deg" },
  { x: "-18vw", y: "-42vh", mobileX: "-18vw", mobileY: "-43vh", rotate: "-7deg" },
  { x: "18vw", y: "-40vh", mobileX: "20vw", mobileY: "-42vh", rotate: "5deg" },
  { x: "-50vw", y: "-4vh", mobileX: "-57vw", mobileY: "-2vh", rotate: "-10deg" },
  { x: "50vw", y: "2vh", mobileX: "57vw", mobileY: "3vh", rotate: "9deg" },
  { x: "-22vw", y: "36vh", mobileX: "-24vw", mobileY: "40vh", rotate: "4deg" },
  { x: "24vw", y: "37vh", mobileX: "24vw", mobileY: "39vh", rotate: "-6deg" },
  { x: "-31vw", y: "-24vh", mobileX: "-40vw", mobileY: "-24vh", rotate: "7deg" },
  { x: "33vw", y: "-20vh", mobileX: "40vw", mobileY: "-22vh", rotate: "-4deg" },
  { x: "-43vw", y: "-18vh", mobileX: "-54vw", mobileY: "-16vh", rotate: "5deg" },
  { x: "44vw", y: "-15vh", mobileX: "54vw", mobileY: "-15vh", rotate: "-7deg" },
  { x: "-35vw", y: "38vh", mobileX: "-38vw", mobileY: "38vh", rotate: "-9deg" },
  { x: "37vw", y: "40vh", mobileX: "39vw", mobileY: "40vh", rotate: "6deg" },
  { x: "-6vw", y: "-43vh", mobileX: "-8vw", mobileY: "-45vh", rotate: "-3deg" },
  { x: "7vw", y: "42vh", mobileX: "8vw", mobileY: "44vh", rotate: "4deg" },
  { x: "-46vw", y: "12vh", mobileX: "-50vw", mobileY: "16vh", rotate: "6deg" },
  { x: "46vw", y: "-8vh", mobileX: "50vw", mobileY: "-10vh", rotate: "-5deg" },
  { x: "-29vw", y: "-39vh", mobileX: "-30vw", mobileY: "-40vh", rotate: "-6deg" },
  { x: "30vw", y: "-38vh", mobileX: "31vw", mobileY: "-39vh", rotate: "8deg" },
  { x: "-12vw", y: "40vh", mobileX: "-13vw", mobileY: "42vh", rotate: "5deg" },
  { x: "13vw", y: "-44vh", mobileX: "14vw", mobileY: "-44vh", rotate: "-4deg" },
  { x: "-48vw", y: "-28vh", mobileX: "-53vw", mobileY: "-29vh", rotate: "3deg" },
  { x: "49vw", y: "32vh", mobileX: "53vw", mobileY: "34vh", rotate: "-8deg" },
  { x: "-33vw", y: "9vh", mobileX: "-43vw", mobileY: "12vh", rotate: "-5deg" },
  { x: "34vw", y: "15vh", mobileX: "43vw", mobileY: "18vh", rotate: "7deg" },
] as const;

// One unique artwork per trajectory. Add/remove paths here to tune desktop density.
export const ARTBOARD_HERO_ARTWORK_COUNT = artBoardHeroCardPaths.length;

// Keep in sync with the phone visibility rule in artboard-home.css.
export const ARTBOARD_HERO_MOBILE_ARTWORK_COUNT = 30;

