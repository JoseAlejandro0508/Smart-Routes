@Login
Feature: Login
    User can log in

Scenario: User can log in with valid credentials
	Given a logged out user
	When the user logs in with valid credentials
	Then they log in successfully

Scenario: User cannot log in with invalid credentials
    Given a logged out user
    When the user logs in with invalid credentials
    Then an error is displayed

Scenario: A logged out user is sent to login from the root
    When the user visits the home page
    Then they are redirected to the login page
