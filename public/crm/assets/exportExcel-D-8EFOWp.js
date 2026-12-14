function e(e,t,n,r){let i=e=>e==null?``:String(e).replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`).replace(/"/g,`&quot;`),a=n.map(e=>`<th style="background-color:#1D4ED8;color:#FFFFFF;font-weight:bold;padding:8px;border:1px solid #CBD5E1;text-align:left;">${i(e)}</th>`).join(``),o=r.map(e=>`<tr>${e.map(e=>`<td style="padding:6px 8px;border:1px solid #E2E8F0;mso-number-format:'\\@';">${i(e)}</td>`).join(``)}</tr>`).join(``),s=`
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="UTF-8" />
  <!--[if gte mso 9]>
  <xml>
    <x:ExcelWorkbook>
      <x:ExcelWorksheets>
        <x:ExcelWorksheet>
          <x:Name>${i(t)}</x:Name>
          <x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>
        </x:ExcelWorksheet>
      </x:ExcelWorksheets>
    </x:ExcelWorkbook>
  </xml>
  <![endif]-->
</head>
<body>
  <table>
    <thead><tr>${a}</tr></thead>
    <tbody>${o}</tbody>
  </table>
</body>
</html>`.trim(),c=new Blob([`﻿`,s],{type:`application/vnd.ms-excel;charset=utf-8;`}),l=URL.createObjectURL(c),u=document.createElement(`a`);u.href=l,u.download=e.endsWith(`.xls`)?e:`${e}.xls`,document.body.appendChild(u),u.click(),document.body.removeChild(u),URL.revokeObjectURL(l)}export{e as t};