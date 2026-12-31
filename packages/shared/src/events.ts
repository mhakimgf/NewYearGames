export const SOCKET_EVENTS = {
  ROOM_CREATE: 'room:create',
  ROOM_JOIN: 'room:join',
  ROOM_PLAYER_JOINED: 'room:player_joined',
  ROOM_PLAYER_LEFT: 'room:player_left',
  ROOM_STATE: 'room:state',

  GAME_START: 'game:start',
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
} as const;
