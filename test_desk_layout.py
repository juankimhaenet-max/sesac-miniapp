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


if __name__ == '__main__':
    unittest.main()
