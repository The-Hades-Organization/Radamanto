# Field Agent

Android app for technicians who visit customers. It shows the day's visits, opens the help pages of the company and keeps photos of each visit until they are sent.

- Links of the form `fieldagent://help?page=…` open a help page. The links come in mail and in chat.
- The gallery app of the company reads the photos through the provider `com.example.fieldagent.photos`.
- The company's own launcher, signed with the same key, sends `com.example.fieldagent.WIPE` when a device is lost.

`./gradlew assembleRelease` builds it. There is no server code here.
