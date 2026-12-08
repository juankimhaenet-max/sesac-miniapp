import unittest

from desk_layout import answer_sections, markdown_pages


class AnswerLayoutTests(unittest.TestCase):
    def test_headings_in_code_do_not_become_sections(self):
        answer = '안내 문장\n### 원리\n본문\n```bash\n# 주석\n### 코드 속 주석\n```\n### 비유\n상자'
        sections = answer_sections(answer)
        self.assertEqual([name for name, _ in sections], ['안내', '원리', '비유'])
        self.assertIn('### 코드 속 주석', sections[1][1])
        self.assertIn('안내 문장', sections[0][1])

    def test_code_pages_keep_every_line_and_balanced_fences(self):
        commands = [f'git status # 확인 {i}' for i in range(30)]
        pages = markdown_pages('```bash\n' + '\n'.join(commands) + '\n```')
        self.assertGreater(len(pages), 1)
        for page in pages:
            self.assertEqual(page.count('```') % 2, 0)
        for command in commands:
            self.assertIn(command, '\n'.join(pages))

    def test_long_paragraph_is_paged_without_losing_text(self):
        answer = '변경 내용을 이해하고 다음 단계를 확인합니다. ' * 120
        pages = markdown_pages(answer)
        self.assertGreater(len(pages), 1)
        self.assertEqual(''.join(''.join(pages).split()), ''.join(answer.split()))

    def test_short_answer_stays_unchanged(self):
        answer = '### 설명\n짧은 답변입니다.'
        self.assertEqual(markdown_pages(answer), [answer])

    def test_compact_task_explanation_fits_one_page(self):
        answer = ('### 사용 순서와 원리\n'
                  '1. 확인: 바뀐 파일을 살핍니다.\n'
                  '2. 준비: 이번에 기록할 변경을 고릅니다.\n'
                  '3. 커밋: 내 컴퓨터에 기록합니다.\n'
                  '4. 푸시: GitHub에 올립니다.')
        self.assertEqual(len(markdown_pages(answer, budget=12)), 1)

    def test_compact_command_meaning_and_changes_fit_two_pages(self):
        answer = ('### 명령어의 의미와 변화\n'
                  '- add는 변경을 스테이징하고 .은 현재·하위 폴더를 뜻합니다.\n'
                  '- 새 파일·수정·삭제가 준비되며 무시된 새 파일은 제외합니다.\n'
                  '- 실제 파일과 로컬 기록, 원격은 그대로입니다.\n'
                  '- 커밋과 GitHub 업로드는 별도 명령이 필요합니다.')
        self.assertLessEqual(len(markdown_pages(answer, budget=12)), 2)


if __name__ == '__main__':
    unittest.main()
