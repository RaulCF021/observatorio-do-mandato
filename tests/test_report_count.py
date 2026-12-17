import unittest
from collect import report_count


class ReportTests(unittest.TestCase):
    def test_explicit_zero_is_scoped_to_member_year_and_item(self):
        page = ('/deputados/42/presenca-plenario/2026<li class="atuacao__item">'
                '<span class="atuacao__tipo">relatadas <a href="#">?</a></span>'
                '<span class="atuacao__quantidade">0</span></li>')
        self.assertEqual(report_count(page,42,2026),0)
        self.assertIsNone(report_count(page,42,2025))
        self.assertIsNone(report_count(page,43,2026))
        self.assertIsNone(report_count(page.replace('relatadas','apresentadas'),42,2026))

    def test_reports(self):
        link = ('<a class="atuacao__quantidade" href="https://www.camara.leg.br/busca-portal?'
                'q&#x3D;relatores.ideCadastro: 204501 AND relatores.dataInicioRelator:'
                '[2026-01-01 TO 2026-12-31]">19</a>')
        for help_text in ('', '<a href="#"><span>Sobre Relatadas</span>?</a>'):
            page = '<a href="outra">309</a><span>relatadas '+help_text+'</span>'+link
            self.assertEqual(report_count(page,204501,2026),19)
        self.assertIsNone(report_count(link,20450,2026))
        self.assertIsNone(report_count(link,204501,2025))
        self.assertEqual(report_count(link.replace('>19<','>0<'),204501,2026),0)
        self.assertIsNone(report_count('<a href="#">10</a>',204501,2026))
