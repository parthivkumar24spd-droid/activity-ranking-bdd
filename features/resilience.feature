@resilience
Feature: Behaviour when Open-Meteo misbehaves
  As a user
  I want clear, honest errors (or a degraded answer) when weather data is unavailable
  So that the front end can tell me what happened and whether to retry

  Background:
    Given the Open-Meteo gazetteer contains the standard test locations

  Scenario: Forecast API returns a server error
    Given the Open-Meteo "forecast" endpoint fails with "error"
    When I request rankings for city "Lisbon"
    Then the response status is 502
    And the error code is "UPSTREAM_ERROR"
    And the error message does not leak upstream details

  Scenario: Geocoding API returns a server error when resolving a city
    Given the Open-Meteo "geocoding" endpoint fails with "error"
    When I request rankings for city "Lisbon"
    Then the response status is 502
    And the error code is "UPSTREAM_ERROR"

  Scenario: Open-Meteo rate limits the API
    Given the Open-Meteo "forecast" endpoint fails with "rate_limited"
    When I request rankings for city "Lisbon"
    Then the response status is 503
    And the error code is "UPSTREAM_RATE_LIMITED"
    And the response has a Retry-After header

  Scenario: Open-Meteo returns a payload we cannot interpret
    Given the Open-Meteo "forecast" endpoint fails with "malformed"
    When I request rankings for city "Lisbon"
    Then the response status is 502
    And the error code is "UPSTREAM_INVALID_RESPONSE"

  @slow
  Scenario: Open-Meteo is too slow to answer
    Given the Open-Meteo "forecast" endpoint fails with "slow"
    When I request rankings for city "Lisbon"
    Then the response status is 504
    And the error code is "UPSTREAM_TIMEOUT"
    And the API answered in under 7000 ms

  Scenario: Marine data outage degrades Surfing only
    Given the forecast for "Newquay, England" is "clear_warm"
    And the Open-Meteo "marine" endpoint fails with "error"
    When I request rankings for city "Newquay"
    Then the response status is 200
    And every day lists the four activities exactly once
    And on every day "Surfing" has a score of 0
    And the reasoning for "Surfing" on every day mentions any of "unavailable"
    And the response warnings include "MARINE_DATA_UNAVAILABLE"
