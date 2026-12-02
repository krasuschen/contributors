WITH weekly AS (
  SELECT source, campaign, language,
    COUNT(*) FILTER (WHERE (progress & 1) <> 0) AS tagged_or_figure_arrivals,
    COUNT(*) FILTER (WHERE (progress & 2) <> 0) AS lookup_visits,
    COUNT(*) FILTER (WHERE (progress & 4) <> 0) AS successful_lookup_visits,
    COUNT(*) FILTER (WHERE (progress & 12) = 12) AS completed_visits,
    COUNT(*) FILTER (WHERE (progress & 16) <> 0) AS x_composer_visits,
    COUNT(*) FILTER (WHERE source = 'figure' AND (progress & 1) <> 0) AS figure_arrivals,
    COUNT(*) FILTER (WHERE source = 'figure' AND (progress & 3) = 3) AS figure_lookup_visits
  FROM launch_visits
  WHERE day BETWEEN date('now', '-6 days') AND date('now')
  GROUP BY source, campaign, language
)
SELECT *,
  ROUND(100.0 * completed_visits / NULLIF(successful_lookup_visits, 0), 1) AS completion_pct,
  ROUND(100.0 * figure_lookup_visits / NULLIF(figure_arrivals, 0), 1) AS figure_lookup_pct
FROM weekly
ORDER BY tagged_or_figure_arrivals DESC, lookup_visits DESC, source, campaign, language;
