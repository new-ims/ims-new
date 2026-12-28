# Next Steps
- [X] Define the config model for enter step, and complete step
  - [X] Define an (Union) type that the complete step method returns (next step, home, go away)
  - [ ] Add Logical function - Pure function - that calculates the next step based on the current process model and the result of the complete step method
- [X] Add the "enter step" method to the process store
- [ ] Add "complete step" methods to the process store
- [ ] Implement the 2 scenarios in the store
- [X] Connect the store selected step to the Tabs Control in the Shell Component
  

- [X] Implemement the "current Info tab" state in the process store
- [X] Allow to switch current Info tab by the user
- [X] Connect "current info" to the Tabs Control in the Shell Component


# Forms
- [x] The withOptions requires a little more thinking. there are some edge cases that we need to consider
  1. The form holds CodeValue and the lookup is a list of CodeValue objects, so we need to ensure that the comparison and selection logic correctly matches the values.
  2. The form holds only the code and the lookup is a list of CodeValue objects, so we need to ensure that the comparison and selection logic correctly matches the code with the corresponding CodeValue object.
  3. The lookup holds CodeValueDescription objects, and the form holds either a reference to one or just code.
  4. There are other types, not just CodeValue, for example KeyValue or arrays or tuples
  5. The are complex objects as options, we present a value calculated from the option, and we hold in the form a unique identifier of that object.


- [ ] Layout components
- [ ] missing controls (radio, toggle, auto complete)
- [ ] Config improvements
- [ ] Writeback


Scenario 1
----------
- User clicks on a tab
- Selected step is updated locally on State
- We call the "Enter Step" API with the newly selected step
  - While we are in "Enter Step" the UI is "busy" 

Scenario 2
----------

- User clicks on the "Complete Step" Button
- We call the "Complete Step" API with the currently selected step
  - While we are in "Complete Step" the UI is "busy"
  - Once the "Complete Step" API is completed, we get a new process model from the server so we switch it locally
  - The "Selected step" does not change yet, we get from the server the same selected step as before
- There is a logic (we will talk about it in a second) that decides what is the next enabled step and selects it in the process model - TBD
- We now switch the current process in the store, so that the new process reflects the newly selected step, task, and everything
- The UI reflects the "selected step"
- And then - the "Enter Step" Process begins exactly as described in Scenario 1



                     Change the current selected step without calculation --|
                                                                            |
Complete Step -----> Calculate the current selected Step          -----------> Enter Step



# Kobi Tasks

1. Create Components for Layout, Controls, Expanders, etc
2. Implement "Writeback" package that allows to support different types of form writeback to process store




