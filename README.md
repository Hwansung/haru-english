# 하루영어

하루 15~30분, 문장 하나와 단어 퀴즈로 이어 가는 개인용 영어 연습장입니다.
폰 브라우저에서 주소를 열고 "홈 화면에 추가"를 누르면 앱처럼 쓸 수 있습니다.

## 들어 있는 것

- **오늘의 표**: 하루 분량을 조각 세 개(문장, 단어, 문법·말하기)로 나눈 탑승권. 조각 하나만 해도 출석입니다.
- **오늘의 문장**: 글자 없이 듣기 → 빈칸 받아쓰기 → 대본과 소리 설명 → 따라 말하기 3회.
- **단어 퀴즈**: 핵심 단어 3,009개. 아는 단어는 걸러 내고, 모르는 단어만 간격을 두고 다시 묻습니다.
- **시작 진단**: 단어 수준, 문법 고르기, 받아쓰기, 말하기를 약 20분에 잽니다.
- **기록**: 출석, 단어 통계, 주간 기록 내보내기, 백업과 복원.

문법 지도와 만화, 말로 대답하기, 영상 듣기는 다음 업데이트에서 추가됩니다.

## 구조

빌드 과정이 없는 정적 웹앱입니다. 폴더를 그대로 정적 호스팅에 올리면 동작합니다.

```
index.html, css/, js/     앱
data/index.json           자료 목록 (어떤 파일과 음성이 준비됐는지)
data/words/               단어 묶음 (묶음마다 최대 125개)
data/sentences/           오늘의 문장 (주 단위 파일)
data/diagnostic.json      진단 문항
audio/w, audio/x          단어와 예문 음성
audio/s, audio/d          문장과 진단 음성
sw.js                     오프라인 동작
```

학습 기록은 기기 안(IndexedDB)에만 저장되며 어디로도 전송되지 않습니다.
단, "마이크로 말하기"를 쓰면 브라우저의 음성 인식 기능이 말소리를 구글 서버로 보내 글자로 바꿉니다.

## 자료 출처와 이용 조건

- 일반 단어 목록(`data/words/ngsl-*.json`의 표제어와 순위)은 **New General Service List 1.2**를 바탕으로 합니다.
  Browne, C., Culligan, B., and Phillips, J. (2013). The New General Service List. https://www.newgeneralservicelist.com
  이 목록은 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 조건으로 공개되어 있으며,
  여기에 한국어 뜻과 예문을 덧붙인 `data/words/ngsl-*.json` 파일도 같은 CC BY-SA 4.0 조건을 따릅니다.
- 출장·회의 단어, 오늘의 문장, 진단 문항은 이 앱을 위해 새로 썼습니다.
- 음성은 [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)(Apache-2.0)으로 미리 만들었습니다.
- 복습 간격 계산에는 [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs)(MIT)를 씁니다. 사용 조건 전문은 `vendor/ts-fsrs.LICENSE`에 있습니다.
