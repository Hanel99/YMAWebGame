// 규칙이 비슷한 게임을 하나로 묶은 것. 판마다 장면 하나가 무작위로 정해진다.
// 장면은 각 파일에서 Xmas.scenes에 등록한다. 장면을 더하거나 빼려면 아래 목록만 고치면 된다.
GAMES.santapick = Xmas.mix('산타의 선택', ['stocking', 'bulbs', 'nicelist']);                      // 하나씩 탈락하고 마지막 둘에서 공개
GAMES.xmasrace = Xmas.mix('크리스마스 레이스', ['sleighrace', 'treeclimb', 'snowboard', 'rocket']);   // 먼저 닿는 사람이 이기는 경주
