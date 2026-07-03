// Reference implementation — Apex resolver called by the agent's before_reasoning.
// Cleaned copy of the working class from this project (renamed generically).
// See ../../02-agent-script-guide.md for how this fits into the agent, and
// ../../00-overview.md for the placeholder legend.
//
// Adapt the identifier resolution and SOQL to your own object/fields — the
// pattern to reproduce is: resolve identity -> query with sharing enforced ->
// return a deterministic, LLM-safe summary string.
public with sharing class GetMyOpenCases {
    public class Input {
        @InvocableVariable(required=true)
        public String contactIdentifier;
    }

    public class Output {
        @InvocableVariable
        public String casesSummary;
    }

    @InvocableMethod(label='Get My Open Cases' description='Returns up to five open cases for a contact id or email.')
    public static List<Output> getCases(List<Input> inputs) {
        List<Output> outputs = new List<Output>();
        if (inputs == null || inputs.isEmpty()) {
            outputs.add(buildOutput('I cannot find a contact identifier for this chat yet.'));
            return outputs;
        }

        String identifier = String.isBlank(inputs[0].contactIdentifier) ? null : inputs[0].contactIdentifier.trim();
        if (String.isBlank(identifier)) {
            outputs.add(buildOutput('I cannot verify who you are in this chat session.'));
            return outputs;
        }

        Contact matchedContact = resolveContact(identifier);

        if (matchedContact == null) {
            outputs.add(buildOutput('I could not match your authenticated profile to a Salesforce Contact.'));
            return outputs;
        }

        List<Case> openCases = [
            SELECT CaseNumber, Subject, Status, CreatedDate
            FROM Case
            WHERE ContactId = :matchedContact.Id
            AND IsClosed = false
            WITH USER_MODE
            ORDER BY CreatedDate DESC
            LIMIT 5
        ];

        if (openCases.isEmpty()) {
            outputs.add(buildOutput('You currently have no open cases.'));
            return outputs;
        }

        List<String> lines = new List<String>();
        lines.add('Open cases for ' + matchedContact.Name + ':');
        for (Case c : openCases) {
            lines.add('- #' + c.CaseNumber + ' | ' + c.Status + ' | ' + String.valueOf(c.Subject));
        }
        outputs.add(buildOutput(String.join(lines, '\n')));
        return outputs;
    }

    private static Contact resolveContact(String identifier) {
        // 1) Salesforce Contact Id.
        if (identifier.startsWith('003')) {
            List<Contact> contactsById = [
                SELECT Id, Name, Email
                FROM Contact
                WHERE Id = :identifier
                WITH USER_MODE
                LIMIT 1
            ];
            if (!contactsById.isEmpty()) {
                return contactsById[0];
            }
        }

        // 2) Email address (either passed directly, or resolved from a MessagingEndUser below).
        if (identifier.contains('@')) {
            List<Contact> contactsByEmail = [
                SELECT Id, Name, Email
                FROM Contact
                WHERE Email = :identifier
                WITH USER_MODE
                LIMIT 1
            ];
            if (!contactsByEmail.isEmpty()) {
                return contactsByEmail[0];
            }
        }

        // 3) MessagingEndUser Id: User Verification does NOT auto-populate ContactId.
        // It only stamps the JWT "sub" claim onto MessagingPlatformKey, in the form
        // "v2/iamessage/AUTH/{config}/uid:{sub}". Our identity-token endpoint sets
        // sub=contactId (or email), so we parse it back out here and resolve the
        // Contact from it.
        if (identifier.length() == 15 || identifier.length() == 18) {
            try {
                List<MessagingEndUser> endUsers = [
                    SELECT Id, ContactId, MessagingPlatformKey
                    FROM MessagingEndUser
                    WHERE Id = :identifier
                    WITH USER_MODE
                    LIMIT 1
                ];
                if (!endUsers.isEmpty()) {
                    MessagingEndUser endUser = endUsers[0];
                    if (endUser.ContactId != null) {
                        List<Contact> contactsByEndUser = [
                            SELECT Id, Name, Email
                            FROM Contact
                            WHERE Id = :endUser.ContactId
                            WITH USER_MODE
                            LIMIT 1
                        ];
                        if (!contactsByEndUser.isEmpty()) {
                            return contactsByEndUser[0];
                        }
                    }

                    String uid = extractUidFromPlatformKey(endUser.MessagingPlatformKey);
                    if (String.isNotBlank(uid)) {
                        Contact matchedFromUid = resolveContact(uid);
                        if (matchedFromUid != null) {
                            return matchedFromUid;
                        }
                    }
                }
            } catch (Exception e) {
                // Not a valid MessagingEndUser id; fall through to unresolved.
            }
        }

        return null;
    }

    private static String extractUidFromPlatformKey(String platformKey) {
        if (String.isBlank(platformKey)) {
            return null;
        }
        Integer idx = platformKey.lastIndexOf('uid:');
        if (idx < 0) {
            return null;
        }
        return platformKey.substring(idx + 'uid:'.length()).trim();
    }

    private static Output buildOutput(String summary) {
        Output o = new Output();
        o.casesSummary = summary;
        return o;
    }
}
