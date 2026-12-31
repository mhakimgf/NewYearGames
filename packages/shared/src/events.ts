export const SOCKET_EVENTS = {
  ROOM_CREATE: 'room:create',
  ROOM_JOIN: 'room:join',
  ROOM_PLAYER_JOINED: 'room:player_joined',
  ROOM_PLAYER_LEFT: 'room:player_left',
  ROOM_STATE: 'room:state',

  GAME_START: 'game:start',
  GAME_SET_MODE: 'game:set_mode',
  GAME_ROUND_START: 'game:round_start',
  GAME_QUESTION_UPDATE: 'game:question_update',
  GAME_FINISH: 'game:finish',

  VOTE_SUBMIT: 'vote:submit',
  VOTE_PROGRESS: 'vote:progress',
  VOTE_CLOSED: 'vote:closed',

  RESULT_REVEAL: 'result:reveal',
  RESULT_UPDATE: 'result:update',

  HOST_SKIP_QUESTION: 'host:skip_question',
  HOST_END_VOTING: 'host:end_voting',
  HOST_NEXT_ROUND: 'host:next_round',
  HOST_RESET_GAME: 'host:reset_game',
  HOST_AUTH: 'host:auth',
  HOST_RELEASE_PLAYER: 'host:release_player',

  // Game Anjing events
  ANJING_START_ROUND: 'anjing:start_round',
  ANJING_SUBMIT_QUESTION: 'anjing:submit_question',
  ANJING_SUBMIT_ANSWER: 'anjing:submit_answer',
  ANJING_REQUEST_CHALLENGE: 'anjing:request_challenge',
  ANJING_DECIDE_CHALLENGER: 'anjing:decide_challenger',
  ANJING_SUBMIT_SUIT: 'anjing:submit_suit',
  ANJING_NEXT_ROUND: 'anjing:next_round',
  ANJING_SKIP_ROUND: 'anjing:skip_round',
  ANJING_SECRET_QUESTION: 'anjing:secret_question',
} as const;
